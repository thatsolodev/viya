package expo.modules.viyapotoken

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.ServiceConnection
import android.os.Bundle
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.Message
import android.os.Messenger
import android.util.Log
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withTimeoutOrNull
import java.util.UUID

class ViyaPoTokenModule : Module() {
    private val mutex = Mutex()
    private val cache = mutableMapOf<String, Map<String, Any>>()
    private var connection: ServiceConn? = null
    private var requestId = 0
    private var pending: CompletableDeferred<Bundle>? = null

    private val replyMessenger by lazy {
        Messenger(Handler(Looper.getMainLooper()) { message ->
            if (message.what == PoTokenIpc.MINT && message.arg1 == requestId) {
                pending?.complete(message.data)
            }
            true
        })
    }

    override fun definition() = ModuleDefinition {
        Name("ViyaPoToken")

        AsyncFunction("mintPoToken") Coroutine { videoId: String, visitorData: String ->
            val context = appContext.reactContext ?: return@Coroutine null
            val cacheKey = "$visitorData:$videoId"
            mutex.withLock {
                val now = System.currentTimeMillis()
                cache[cacheKey]?.let { cached ->
                    val exp = (cached["expiresAtMs"] as? Long) ?: 0L
                    if (now < exp) return@withLock cached
                }

                val result = mintViaService(context.applicationContext, videoId, visitorData)
                if (result != null) {
                    cache[cacheKey] = result
                }
                result
            }
        }

        AsyncFunction("registerStreamProxy") { url: String, headers: Map<String, String> ->
            appContext.reactContext?.cacheDir?.let { ViyaStreamProxy.initCacheDir(it) }
            ViyaStreamProxy.register(url, headers)
        }

        AsyncFunction("getCachedTrackUrl") { cacheKey: String ->
            appContext.reactContext?.cacheDir?.let { ViyaStreamProxy.initCacheDir(it) }
            ViyaStreamProxy.getCachedUrl(cacheKey)
        }

        AsyncFunction("cacheTrackAudio") Coroutine { cacheKey: String, url: String, headers: Map<String, String> ->
            appContext.reactContext?.cacheDir?.let { ViyaStreamProxy.initCacheDir(it) }
            withContext(Dispatchers.IO) {
                ViyaStreamProxy.cacheAudio(cacheKey, url, headers)
            }
        }

        AsyncFunction("clearAudioCache") {
            appContext.reactContext?.cacheDir?.let { ViyaStreamProxy.initCacheDir(it) }
            ViyaStreamProxy.clearCache()
        }

        AsyncFunction("registerSabrProxy") {
            sabrUrl: String,
            ustreamerConfigB64: String,
            poToken: String,
            itag: Int,
            lastModified: Double,
            xtags: String,
            mimeType: String,
            userAgent: String,
            ->
            ViyaStreamProxy.registerSabr(
                SabrStreamProxy.SabrEntry(
                    sabrUrl = sabrUrl,
                    ustreamerConfigB64 = ustreamerConfigB64,
                    poToken = poToken,
                    itag = itag,
                    lastModified = lastModified.toLong(),
                    xtags = xtags,
                    mimeType = mimeType,
                    userAgent = userAgent,
                )
            )
        }

        AsyncFunction("extractNewPipeStreams") Coroutine { videoId: String ->
            withContext(Dispatchers.IO) {
                ViyaNewPipeExtractor.extract(videoId)
            }
        }

        OnDestroy {
            disconnect()
        }
    }

    private suspend fun mintViaService(
        context: Context,
        videoId: String,
        visitorData: String,
    ): Map<String, Any>? {
        return try {
            withTimeoutOrNull(25_000L) {
                val active = connect(context)
                val service = active.ready.await()
                val response = CompletableDeferred<Bundle>()
                pending = response
                service.send(
                    Message.obtain(null, PoTokenIpc.MINT, ++requestId, 0).apply {
                        replyTo = replyMessenger
                        data = Bundle().apply {
                            putString(PoTokenIpc.VIDEO_ID, videoId)
                            putString(PoTokenIpc.VISITOR_DATA, visitorData)
                        }
                    }
                )
                val data = response.await()
                val failureStage = data.getString(PoTokenIpc.FAILURE_STAGE)
                if (failureStage != null) {
                    Log.e("ViyaPoToken", "mintViaService failed at stage=$failureStage")
                    return@withTimeoutOrNull null
                }
                val playerToken = data.getString(PoTokenIpc.PLAYER_TOKEN) ?: return@withTimeoutOrNull null
                val videoToken = data.getString(PoTokenIpc.VIDEO_TOKEN) ?: return@withTimeoutOrNull null
                val userAgent = data.getString(PoTokenIpc.USER_AGENT) ?: ""
                val expiresAtMs = data.getLong(PoTokenIpc.EXPIRES_AT, System.currentTimeMillis() + 3600_000L)
                mapOf(
                    "playerRequestToken" to playerToken,
                    "streamingDataToken" to videoToken,
                    "visitorData" to visitorData,
                    "userAgent" to userAgent,
                    "expiresAtMs" to expiresAtMs
                )
            }
        } catch (_: Throwable) {
            disconnect()
            null
        } finally {
            pending = null
        }
    }

    private fun connect(context: Context): ServiceConn {
        connection?.let { return it }
        val conn = ServiceConn()
        connection = conn
        val intent = Intent(context, PoTokenService::class.java).apply {
            action = "viya.potoken.${UUID.randomUUID()}"
        }
        val bound = context.bindService(intent, conn, Context.BIND_AUTO_CREATE)
        if (!bound) {
            disconnect()
            throw IllegalStateException("Failed to bind PoTokenService")
        }
        return conn
    }

    private fun disconnect() {
        val context = appContext.reactContext?.applicationContext
        val conn = connection
        connection = null
        if (context != null && conn != null) {
            runCatching { context.unbindService(conn) }
        }
    }

    private inner class ServiceConn : ServiceConnection {
        val ready = CompletableDeferred<Messenger>()

        override fun onServiceConnected(name: ComponentName, service: IBinder) {
            if (!ready.isCompleted) ready.complete(Messenger(service))
        }

        override fun onServiceDisconnected(name: ComponentName) {
            if (connection === this) connection = null
        }
    }
}
