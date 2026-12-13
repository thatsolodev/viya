package expo.modules.viyapotoken

import android.util.Base64
import android.util.Log
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import java.io.ByteArrayOutputStream
import java.io.IOException
import java.io.OutputStream
import java.util.concurrent.TimeUnit

internal object SabrStreamProxy {
    private const val TAG = "ViyaSabrProxy"

    private const val UMP_MEDIA_HEADER = 20
    private const val UMP_MEDIA = 21
    private const val UMP_MEDIA_END = 22
    private const val UMP_NEXT_REQUEST_POLICY = 35
    private const val UMP_SABR_REDIRECT = 43
    private const val UMP_SABR_ERROR = 44
    private const val UMP_END_OF_TRACK = 62

    data class SabrEntry(
        val sabrUrl: String,
        val ustreamerConfigB64: String,
        val poToken: String,
        val itag: Int,
        val lastModified: Long,
        val xtags: String,
        val mimeType: String,
        val userAgent: String,
    )

    private data class MediaHeaderInfo(
        val headerId: Int,
        val itag: Int,
        val isInit: Boolean,
        val segmentNum: Int,
        val startMs: Long,
        val durationMs: Long,
        val timeRangeRaw: ByteArray?,
    )

    private val httpClient = OkHttpClient.Builder()
        .connectTimeout(12, TimeUnit.SECONDS)
        .readTimeout(20, TimeUnit.SECONDS)
        .followRedirects(true)
        .followSslRedirects(true)
        .build()

    fun streamToClient(entry: SabrEntry, output: OutputStream, method: String) {
        if (method == "HEAD") {
            val headersBlock = "HTTP/1.1 200 OK\r\n" +
                "Content-Type: ${entry.mimeType}\r\n" +
                "Connection: close\r\n\r\n"
            output.write(headersBlock.toByteArray(Charsets.US_ASCII))
            output.flush()
            return
        }

        val ucfgNormalized = entry.ustreamerConfigB64
            .replace('-', '+')
            .replace('_', '/')
            .let { s ->
                val rem = s.length % 4
                if (rem == 0) s else s + "=".repeat(4 - rem)
            }
        val ucfgBytes = Base64.decode(ucfgNormalized, Base64.DEFAULT)
        val poTokenBytes = if (entry.poToken.isNotBlank()) {
            Base64.decode(entry.poToken, Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
        } else {
            ByteArray(0)
        }
        Log.d(TAG, "Starting SABR itag=${entry.itag} ucfg=${ucfgBytes.size}B pot=${poTokenBytes.size}B")

        var activeUrl = entry.sabrUrl
        var playbackCookie: ByteArray? = null
        var playerTimeMs = 0L
        var maxEndMs = 0L
        var maxEndSegment = 0
        var hasInit = false
        var lastTimeRangeRaw: ByteArray? = null
        var sentHeaders = false

        for (rn in 0 until 60) {
            val reqUrl = appendRn(activeUrl, rn)
            val bodyBytes = buildAbrRequest(
                entry = entry,
                ucfgBytes = ucfgBytes,
                poTokenBytes = poTokenBytes,
                playbackCookie = playbackCookie,
                playerTimeMs = playerTimeMs,
                hasBuffered = hasInit && maxEndSegment > 0,
                bufferedDurationMs = maxEndMs,
                endSegmentIndex = maxEndSegment,
                timeRangeRaw = lastTimeRangeRaw,
            )

            val request = Request.Builder()
                .url(reqUrl)
                .header("Content-Type", "application/x-protobuf")
                .header("Accept", "application/vnd.yt-ump")
                .header("User-Agent", entry.userAgent)
                .header("Origin", "https://www.youtube.com")
                .header("Referer", "https://www.youtube.com/")
                .post(bodyBytes.toRequestBody("application/x-protobuf".toMediaType()))
                .build()

            val respBytes = httpClient.newCall(request).execute().use { res ->
                if (!res.isSuccessful) {
                    Log.e(TAG, "SABR HTTP ${res.code} at rn=$rn")
                    if (!sentHeaders) {
                        val err = "HTTP/1.1 ${res.code} Upstream Error\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"
                        output.write(err.toByteArray(Charsets.US_ASCII))
                        output.flush()
                    }
                    return
                }
                res.body?.bytes() ?: ByteArray(0)
            }

            if (respBytes.isEmpty()) break

            val mediaHeaders = mutableMapOf<Int, MediaHeaderInfo>()
            var endOfTrack = false
            var wroteMediaThisTurn = false
            var backoffMs = 0L

            var pos = 0
            while (pos < respBytes.size) {
                val (partType, p1) = readUmpVarint(respBytes, pos) ?: break
                pos = p1
                val (partSize, p2) = readUmpVarint(respBytes, pos) ?: break
                pos = p2
                if (partSize < 0 || pos + partSize > respBytes.size) break
                val partData = respBytes.copyOfRange(pos, pos + partSize)
                pos += partSize

                when (partType) {
                    UMP_MEDIA_HEADER -> {
                        val mh = parseMediaHeader(partData)
                        if (mh != null) {
                            mediaHeaders[mh.headerId] = mh
                        }
                    }
                    UMP_MEDIA -> {
                        if (partData.isNotEmpty()) {
                            val (hid, hdrLen) = readUmpVarint(partData, 0) ?: continue
                            val mh = mediaHeaders[hid]
                            if (mh != null && (mh.itag == entry.itag || mh.itag == 0)) {
                                val payloadLen = partData.size - hdrLen
                                if (payloadLen > 0) {
                                    if (!sentHeaders) {
                                        val headersBlock = "HTTP/1.1 200 OK\r\n" +
                                            "Content-Type: ${entry.mimeType}\r\n" +
                                            "Connection: close\r\n\r\n"
                                        output.write(headersBlock.toByteArray(Charsets.US_ASCII))
                                        sentHeaders = true
                                    }
                                    output.write(partData, hdrLen, payloadLen)
                                    wroteMediaThisTurn = true
                                }
                            }
                        }
                    }
                    UMP_MEDIA_END -> {
                        val (hid, _) = readUmpVarint(partData, 0) ?: continue
                        val mh = mediaHeaders[hid]
                        if (mh != null && (mh.itag == entry.itag || mh.itag == 0)) {
                            if (mh.isInit) {
                                hasInit = true
                            } else {
                                if (mh.segmentNum > maxEndSegment) maxEndSegment = mh.segmentNum
                                val segEnd = mh.startMs + mh.durationMs
                                if (segEnd > maxEndMs) maxEndMs = segEnd
                                if (mh.timeRangeRaw != null) lastTimeRangeRaw = mh.timeRangeRaw
                            }
                        }
                    }
                    UMP_NEXT_REQUEST_POLICY -> {
                        val policy = parseNextRequestPolicy(partData)
                        if (policy.first != null) playbackCookie = policy.first
                        if (policy.second > 0L) backoffMs = policy.second
                    }
                    UMP_SABR_REDIRECT -> {
                        val redirectUrl = parseProtoStringField(partData, 1)
                        if (!redirectUrl.isNullOrBlank()) {
                            activeUrl = redirectUrl
                        }
                    }
                    UMP_SABR_ERROR -> {
                        Log.e(TAG, "SABR_ERROR received at rn=$rn")
                        if (!sentHeaders) {
                            val err = "HTTP/1.1 502 SABR Error\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"
                            output.write(err.toByteArray(Charsets.US_ASCII))
                            output.flush()
                        }
                        return
                    }
                    UMP_END_OF_TRACK -> {
                        endOfTrack = true
                    }
                }
            }

            if (wroteMediaThisTurn) {
                output.flush()
            }
            if (endOfTrack) {
                Log.d(TAG, "SABR stream complete at rn=$rn totalMs=$maxEndMs")
                break
            }
            if (!wroteMediaThisTurn) {
                if (backoffMs > 0L && backoffMs <= 3000L) {
                    Thread.sleep(backoffMs)
                } else if (rn > 2) {
                    break
                }
            }
            playerTimeMs = maxEndMs
        }
        if (!sentHeaders) {
            val err = "HTTP/1.1 502 SABR Empty\r\nContent-Length: 0\r\nConnection: close\r\n\r\n"
            output.write(err.toByteArray(Charsets.US_ASCII))
            output.flush()
        }
    }

    private fun appendRn(url: String, rn: Int): String {
        val cleaned = url.replace(Regex("[?&]rn=\\d+"), "")
        val sep = if (cleaned.contains('?')) '&' else '?'
        return "$cleaned${sep}rn=$rn"
    }

    private fun buildAbrRequest(
        entry: SabrEntry,
        ucfgBytes: ByteArray,
        poTokenBytes: ByteArray,
        playbackCookie: ByteArray?,
        playerTimeMs: Long,
        hasBuffered: Boolean,
        bufferedDurationMs: Long,
        endSegmentIndex: Int,
        timeRangeRaw: ByteArray?,
    ): ByteArray {
        val formatId = protoBytes { out ->
            writeProtoVarint(out, 1, entry.itag.toLong())
            if (entry.lastModified > 0L) writeProtoVarint(out, 2, entry.lastModified)
            if (entry.xtags.isNotEmpty()) writeProtoBytes(out, 3, entry.xtags.toByteArray(Charsets.UTF_8))
        }

        val clientAbrState = protoBytes { out ->
            writeProtoVarint(out, 28, playerTimeMs)
            writeProtoVarint(out, 40, 1L) // AUDIO only
        }

        val clientInfo = protoBytes { out ->
            writeProtoBytes(out, 1, "en".toByteArray(Charsets.UTF_8))
            writeProtoVarint(out, 16, 1L) // WEB
            writeProtoBytes(out, 17, "2.20260401.01.00".toByteArray(Charsets.UTF_8))
        }

        val streamerContext = protoBytes { out ->
            writeProtoBytes(out, 1, clientInfo)
            if (poTokenBytes.isNotEmpty()) writeProtoBytes(out, 2, poTokenBytes)
            if (playbackCookie != null && playbackCookie.isNotEmpty()) writeProtoBytes(out, 3, playbackCookie)
        }

        return protoBytes { out ->
            writeProtoBytes(out, 1, clientAbrState)
            writeProtoBytes(out, 2, formatId) // initializationFormatIds
            if (hasBuffered) {
                val br = protoBytes { bOut ->
                    writeProtoBytes(bOut, 1, formatId)
                    writeProtoVarint(bOut, 2, 0L)
                    writeProtoVarint(bOut, 3, bufferedDurationMs)
                    writeProtoVarint(bOut, 4, 1L)
                    writeProtoVarint(bOut, 5, endSegmentIndex.toLong())
                    if (timeRangeRaw != null) writeProtoBytes(bOut, 6, timeRangeRaw)
                }
                writeProtoBytes(out, 3, br)
            }
            writeProtoBytes(out, 5, ucfgBytes)
            writeProtoBytes(out, 16, formatId) // selectedAudioFormatIds
            writeProtoBytes(out, 19, streamerContext)
        }
    }

    private fun parseMediaHeader(data: ByteArray): MediaHeaderInfo? {
        var headerId = 0
        var itag = 0
        var isInit = false
        var segmentNum = 0
        var startMs = 0L
        var durationMs = 0L
        var timeRangeRaw: ByteArray? = null

        var pos = 0
        while (pos < data.size) {
            val (tag, p1) = readProtoVarint(data, pos) ?: break
            pos = p1
            val field = (tag ushr 3).toInt()
            val wire = (tag and 7L).toInt()
            when (wire) {
                0 -> {
                    val (v, p2) = readProtoVarint(data, pos) ?: break
                    pos = p2
                    when (field) {
                        1 -> headerId = v.toInt()
                        3 -> itag = v.toInt()
                        8 -> isInit = v != 0L
                        9 -> segmentNum = v.toInt()
                        11 -> startMs = v
                        12 -> durationMs = v
                    }
                }
                2 -> {
                    val (len, p2) = readProtoVarint(data, pos) ?: break
                    pos = p2
                    val end = pos + len.toInt()
                    if (end > data.size) break
                    if (field == 15) {
                        timeRangeRaw = data.copyOfRange(pos, end)
                    }
                    pos = end
                }
                else -> pos = skipProtoField(data, pos, wire) ?: break
            }
        }
        return MediaHeaderInfo(headerId, itag, isInit, segmentNum, startMs, durationMs, timeRangeRaw)
    }

    private fun parseNextRequestPolicy(data: ByteArray): Pair<ByteArray?, Long> {
        var cookie: ByteArray? = null
        var backoffMs = 0L
        var pos = 0
        while (pos < data.size) {
            val (tag, p1) = readProtoVarint(data, pos) ?: break
            pos = p1
            val field = (tag ushr 3).toInt()
            val wire = (tag and 7L).toInt()
            when (wire) {
                0 -> {
                    val (v, p2) = readProtoVarint(data, pos) ?: break
                    pos = p2
                    if (field == 4) backoffMs = v
                }
                2 -> {
                    val (len, p2) = readProtoVarint(data, pos) ?: break
                    pos = p2
                    val end = pos + len.toInt()
                    if (end > data.size) break
                    if (field == 7) cookie = data.copyOfRange(pos, end)
                    pos = end
                }
                else -> pos = skipProtoField(data, pos, wire) ?: break
            }
        }
        return cookie to backoffMs
    }

    private fun parseProtoStringField(data: ByteArray, targetField: Int): String? {
        var pos = 0
        while (pos < data.size) {
            val (tag, p1) = readProtoVarint(data, pos) ?: break
            pos = p1
            val field = (tag ushr 3).toInt()
            val wire = (tag and 7L).toInt()
            if (wire == 2) {
                val (len, p2) = readProtoVarint(data, pos) ?: break
                pos = p2
                val end = pos + len.toInt()
                if (end > data.size) break
                if (field == targetField) return String(data, pos, len.toInt(), Charsets.UTF_8)
                pos = end
            } else {
                pos = skipProtoField(data, pos, wire) ?: break
            }
        }
        return null
    }

    private fun readUmpVarint(buf: ByteArray, offset: Int): Pair<Int, Int>? {
        if (offset >= buf.size) return null
        val b0 = buf[offset].toInt() and 0xFF
        return when {
            b0 < 128 -> b0 to (offset + 1)
            b0 < 192 -> if (offset + 1 < buf.size) (((b0 and 0x3F) shl 8) or (buf[offset + 1].toInt() and 0xFF)) to (offset + 2) else null
            b0 < 224 -> if (offset + 2 < buf.size) (((b0 and 0x1F) shl 16) or ((buf[offset + 1].toInt() and 0xFF) shl 8) or (buf[offset + 2].toInt() and 0xFF)) to (offset + 3) else null
            b0 < 240 -> if (offset + 3 < buf.size) (((b0 and 0x0F) shl 24) or ((buf[offset + 1].toInt() and 0xFF) shl 16) or ((buf[offset + 2].toInt() and 0xFF) shl 8) or (buf[offset + 3].toInt() and 0xFF)) to (offset + 4) else null
            else -> if (offset + 4 < buf.size) ((buf[offset + 1].toInt() and 0xFF) or ((buf[offset + 2].toInt() and 0xFF) shl 8) or ((buf[offset + 3].toInt() and 0xFF) shl 16) or ((buf[offset + 4].toInt() and 0xFF) shl 24)) to (offset + 5) else null
        }
    }

    private fun readProtoVarint(buf: ByteArray, offset: Int): Pair<Long, Int>? {
        var pos = offset
        var result = 0L
        var shift = 0
        while (pos < buf.size && shift < 64) {
            val b = buf[pos++].toInt() and 0xFF
            result = result or ((b and 0x7F).toLong() shl shift)
            if ((b and 0x80) == 0) return result to pos
            shift += 7
        }
        return null
    }

    private fun skipProtoField(buf: ByteArray, offset: Int, wire: Int): Int? = when (wire) {
        0 -> readProtoVarint(buf, offset)?.second
        1 -> if (offset + 8 <= buf.size) offset + 8 else null
        2 -> readProtoVarint(buf, offset)?.let { (len, p) -> if (p + len <= buf.size) p + len.toInt() else null }
        5 -> if (offset + 4 <= buf.size) offset + 4 else null
        else -> null
    }

    private inline fun protoBytes(block: (ByteArrayOutputStream) -> Unit): ByteArray =
        ByteArrayOutputStream().apply(block).toByteArray()

    private fun writeProtoVarint(out: ByteArrayOutputStream, field: Int, value: Long) {
        writeRawVarint(out, ((field shl 3) or 0).toLong())
        writeRawVarint(out, value)
    }

    private fun writeProtoBytes(out: ByteArrayOutputStream, field: Int, bytes: ByteArray) {
        writeRawVarint(out, ((field shl 3) or 2).toLong())
        writeRawVarint(out, bytes.size.toLong())
        out.write(bytes)
    }

    private fun writeRawVarint(out: ByteArrayOutputStream, value: Long) {
        var v = value
        while ((v and 0x7FL.inv()) != 0L) {
            out.write(((v.toInt() and 0x7F) or 0x80))
            v = v ushr 7
        }
        out.write(v.toInt() and 0x7F)
    }
}
