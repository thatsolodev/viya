package expo.modules.viyapotoken

import android.util.Log
import okhttp3.OkHttpClient
import okhttp3.Request
import java.io.BufferedInputStream
import java.io.BufferedOutputStream
import java.io.IOException
import java.net.InetAddress
import java.net.ServerSocket
import java.net.Socket
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit

internal object ViyaStreamProxy {
    private const val TAG = "ViyaStreamProxy"
    private const val INITIAL_CHUNK_BYTES = 65_536L
    private const val STREAM_CHUNK_BYTES = 524_288L

    private data class StreamEntry(
        val url: String,
        val headers: Map<String, String>,
    )

    private val clenPattern = Regex("[?&]clen=([0-9]+)")
    private val contentRangePattern = Regex("bytes\\s+(\\d+)-(\\d+)/(\\d+|\\*)")
    private val rangeHeaderPattern = Regex("bytes=(\\d+)-(\\d*)")

    private val entries = ConcurrentHashMap<String, StreamEntry>()
    private val sabrEntries = ConcurrentHashMap<String, SabrStreamProxy.SabrEntry>()
    private val executor = Executors.newCachedThreadPool()

    private val httpClient = OkHttpClient.Builder()
        .connectTimeout(12, TimeUnit.SECONDS)
        .readTimeout(20, TimeUnit.SECONDS)
        .followRedirects(true)
        .followSslRedirects(true)
        .build()

    @Volatile
    private var serverSocket: ServerSocket? = null

    @Volatile
    private var port: Int = -1

    @Synchronized
    private fun ensureStarted(): Int {
        if (port > 0 && serverSocket?.isClosed == false) return port
        val socket = ServerSocket(0, 16, InetAddress.getByName("127.0.0.1"))
        serverSocket = socket
        port = socket.localPort
        Thread({
            while (!socket.isClosed) {
                try {
                    val client = socket.accept()
                    executor.execute { handleClient(client) }
                } catch (_: IOException) {
                    break
                }
            }
        }, "ViyaStreamProxyAccept").apply {
            isDaemon = true
            start()
        }
        Log.d(TAG, "Started bounded-range stream proxy on 127.0.0.1:$port")
        return port
    }

    fun register(url: String, headers: Map<String, String>): String {
        val activePort = ensureStarted()
        if (entries.size > 64) {
            entries.clear()
        }
        val id = UUID.randomUUID().toString()
        entries[id] = StreamEntry(url, headers)
        return "http://127.0.0.1:$activePort/stream?id=$id"
    }

    fun registerSabr(entry: SabrStreamProxy.SabrEntry): String {
        val activePort = ensureStarted()
        if (sabrEntries.size > 64) {
            sabrEntries.clear()
        }
        val id = UUID.randomUUID().toString()
        sabrEntries[id] = entry
        return "http://127.0.0.1:$activePort/sabr?id=$id"
    }

    private fun handleClient(socket: Socket) {
        socket.use { sock ->
            try {
                val input = BufferedInputStream(sock.getInputStream())
                val output = BufferedOutputStream(sock.getOutputStream())

                val requestLine = readLine(input) ?: return
                val parts = requestLine.split(" ")
                if (parts.size < 2) return
                val method = parts[0].uppercase()
                val target = parts[1]

                var requestedRange: String? = null
                while (true) {
                    val line = readLine(input) ?: break
                    if (line.isEmpty()) break
                    if (line.startsWith("Range:", ignoreCase = true)) {
                        requestedRange = line.substringAfter(":").trim()
                    }
                }

                val id = target.substringAfter("id=", "").substringBefore("&")
                if (target.startsWith("/sabr")) {
                    val sabrEntry = sabrEntries[id]
                    if (sabrEntry == null) {
                        sendError(output, 404, "Not Found")
                        return
                    }
                    SabrStreamProxy.streamToClient(sabrEntry, output, method)
                    return
                }
                val entry = entries[id]
                if (entry == null) {
                    sendError(output, 404, "Not Found")
                    return
                }

                val parsedRange = requestedRange?.let { rangeHeaderPattern.find(it) }
                val startOffset = parsedRange?.groupValues?.get(1)?.toLongOrNull() ?: 0L
                val explicitEnd = parsedRange?.groupValues?.get(2)?.takeIf { it.isNotEmpty() }?.toLongOrNull()
                val knownTotal = clenPattern.find(entry.url)?.groupValues?.get(1)?.toLongOrNull()

                val firstChunkEnd = when {
                    explicitEnd != null -> minOf(explicitEnd, startOffset + INITIAL_CHUNK_BYTES - 1L)
                    knownTotal != null -> minOf(knownTotal - 1L, startOffset + INITIAL_CHUNK_BYTES - 1L)
                    else -> startOffset + INITIAL_CHUNK_BYTES - 1L
                }

                if (firstChunkEnd < startOffset) {
                    sendError(output, 416, "Range Not Satisfiable")
                    return
                }

                val firstResp = fetchRange(entry, startOffset, firstChunkEnd)
                firstResp.use { res ->
                    if (res.code != 200 && res.code != 206) {
                        Log.e(TAG, "Upstream error HTTP ${res.code} for range=$startOffset-$firstChunkEnd")
                        sendError(output, res.code, "Upstream HTTP ${res.code}")
                        return
                    }

                    val contentType = res.header("Content-Type") ?: "audio/mp4"
                    val totalSize = parseTotalFromRange(res.header("Content-Range"))
                        ?: knownTotal
                        ?: res.header("Content-Length")?.toLongOrNull()?.let { startOffset + it }
                        ?: -1L

                    val responseEnd = when {
                        explicitEnd != null && totalSize > 0L -> minOf(explicitEnd, totalSize - 1L)
                        explicitEnd != null -> explicitEnd
                        totalSize > 0L -> totalSize - 1L
                        else -> -1L
                    }

                    val statusLine = if (parsedRange != null && totalSize > 0L) {
                        "HTTP/1.1 206 Partial Content\r\n" +
                            "Content-Range: bytes $startOffset-$responseEnd/$totalSize\r\n" +
                            "Content-Length: ${responseEnd - startOffset + 1L}\r\n"
                    } else if (totalSize > 0L) {
                        "HTTP/1.1 200 OK\r\n" +
                            "Content-Length: $totalSize\r\n"
                    } else {
                        "HTTP/1.1 200 OK\r\n"
                    }

                    val headersBlock = statusLine +
                        "Content-Type: $contentType\r\n" +
                        "Accept-Ranges: bytes\r\n" +
                        "Connection: close\r\n\r\n"
                    output.write(headersBlock.toByteArray(Charsets.US_ASCII))
                    output.flush()

                    if (method == "HEAD") return

                    val firstBytes = res.body?.bytes() ?: ByteArray(0)
                    if (firstBytes.isEmpty()) return
                    output.write(firstBytes)
                    output.flush()

                    var nextOffset = startOffset + firstBytes.size.toLong()
                    while (responseEnd < 0L || nextOffset <= responseEnd) {
                        val chunkEnd = if (responseEnd >= 0L) {
                            minOf(responseEnd, nextOffset + STREAM_CHUNK_BYTES - 1L)
                        } else {
                            nextOffset + STREAM_CHUNK_BYTES - 1L
                        }
                        if (chunkEnd < nextOffset) break

                        val chunkResp = fetchRange(entry, nextOffset, chunkEnd)
                        val chunkBytes = chunkResp.use { cr ->
                            if (cr.code != 200 && cr.code != 206) {
                                Log.e(TAG, "Chunk error HTTP ${cr.code} at range=$nextOffset-$chunkEnd")
                                return
                            }
                            cr.body?.bytes() ?: ByteArray(0)
                        }
                        if (chunkBytes.isEmpty()) break
                        output.write(chunkBytes)
                        output.flush()
                        nextOffset += chunkBytes.size.toLong()
                        if (chunkBytes.size.toLong() < (chunkEnd - (nextOffset - chunkBytes.size.toLong()) + 1L)) {
                            break
                        }
                    }
                }
            } catch (_: IOException) {
                // Normal when ExoPlayer closes socket on seek/skip
            } catch (error: Throwable) {
                Log.e(TAG, "Proxy error: ${error.message}", error)
            }
        }
    }

    private fun fetchRange(entry: StreamEntry, start: Long, end: Long): okhttp3.Response {
        val builder = Request.Builder()
            .url(entry.url)
            .header("Accept", "*/*")
            .header("Accept-Encoding", "identity")
            .header("Range", "bytes=$start-$end")
        entry.headers.forEach { (k, v) ->
            builder.header(k, v)
        }
        return httpClient.newCall(builder.build()).execute()
    }

    private fun parseTotalFromRange(contentRange: String?): Long? {
        if (contentRange == null) return null
        val match = contentRangePattern.find(contentRange.trim()) ?: return null
        return match.groupValues[3].toLongOrNull()
    }

    private fun readLine(input: BufferedInputStream): String? {
        val sb = StringBuilder()
        while (true) {
            val b = input.read()
            if (b == -1) return if (sb.isEmpty()) null else sb.toString()
            if (b == '\n'.code) {
                if (sb.isNotEmpty() && sb[sb.length - 1] == '\r') {
                    sb.setLength(sb.length - 1)
                }
                return sb.toString()
            }
            sb.append(b.toChar())
        }
    }

    private fun sendError(output: BufferedOutputStream, code: Int, message: String) {
        val body = message.toByteArray(Charsets.UTF_8)
        val resp = "HTTP/1.1 $code $message\r\nContent-Length: ${body.size}\r\nConnection: close\r\n\r\n"
        output.write(resp.toByteArray(Charsets.US_ASCII))
        output.write(body)
        output.flush()
    }
}
