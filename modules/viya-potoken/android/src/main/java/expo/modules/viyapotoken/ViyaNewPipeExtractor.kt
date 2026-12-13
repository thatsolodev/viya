package expo.modules.viyapotoken

import android.util.Log
import okhttp3.OkHttpClient
import okhttp3.RequestBody.Companion.toRequestBody
import org.schabi.newpipe.extractor.NewPipe
import org.schabi.newpipe.extractor.ServiceList
import org.schabi.newpipe.extractor.downloader.Downloader
import org.schabi.newpipe.extractor.downloader.Request
import org.schabi.newpipe.extractor.downloader.Response
import java.util.concurrent.TimeUnit

internal object ViyaNewPipeExtractor {
    private const val TAG = "ViyaNewPipe"
    private const val DEFAULT_UA =
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/135.0.0.0 Safari/537.36"

    @Volatile
    private var initialized = false

    private class ViyaOkHttpDownloader : Downloader() {
        private val client = OkHttpClient.Builder()
            .connectTimeout(20, TimeUnit.SECONDS)
            .readTimeout(20, TimeUnit.SECONDS)
            .build()

        override fun execute(request: Request): Response {
            val builder = okhttp3.Request.Builder()
                .method(request.httpMethod(), request.dataToSend()?.toRequestBody())
                .url(request.url())

            request.headers().forEach { (key, values) ->
                values.forEach { value -> builder.addHeader(key, value) }
            }
            if (!request.headers().containsKey("User-Agent") && !request.headers().containsKey("user-agent")) {
                builder.addHeader("User-Agent", DEFAULT_UA)
            }

            client.newCall(builder.build()).execute().use { res ->
                val body = res.body?.string() ?: ""
                return Response(
                    res.code,
                    res.message,
                    res.headers.toMultimap(),
                    body,
                    res.request.url.toString()
                )
            }
        }
    }

    @Synchronized
    private fun ensureInitialized() {
        if (initialized) return
        NewPipe.init(ViyaOkHttpDownloader())
        initialized = true
    }

    fun extract(videoId: String): List<Map<String, Any>> {
        return try {
            ensureInitialized()
            val extractor = ServiceList.YouTube.getStreamExtractor("https://www.youtube.com/watch?v=$videoId")
            extractor.fetchPage()

            val out = mutableListOf<Map<String, Any>>()
            extractor.audioStreams
                .filter { it.isUrl && it.content.isNotBlank() }
                .sortedByDescending { it.bitrate }
                .forEach { stream ->
                    out.add(
                        mapOf(
                            "url" to stream.content,
                            "bitrate" to stream.bitrate,
                            "itag" to stream.itag,
                            "mimeType" to (stream.format?.mimeType ?: "audio/mp4"),
                            "isHls" to false,
                        )
                    )
                }

            val hlsUrl = extractor.hlsUrl
            if (!hlsUrl.isNullOrBlank()) {
                out.add(
                    mapOf(
                        "url" to hlsUrl,
                        "bitrate" to 128_000,
                        "itag" to 0,
                        "mimeType" to "application/x-mpegURL",
                        "isHls" to true,
                    )
                )
            }

            Log.d(TAG, "Extracted ${out.size} streams for vid=$videoId")
            out
        } catch (error: Throwable) {
            Log.e(TAG, "NewPipe extract failed for vid=$videoId: ${error.message}", error)
            emptyList()
        }
    }
}
