package expo.modules.viyapotoken

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.ServiceConnection
import android.media.audiofx.BassBoost
import android.media.audiofx.Equalizer
import android.media.audiofx.Virtualizer
import android.os.Bundle
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.Message
import android.os.Messenger
import android.speech.RecognizerIntent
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
    private var speechPending: CompletableDeferred<String?>? = null
    private val speechRequestCode = 9412
    private var nativeEqualizer: Equalizer? = null
    private var nativeVirtualizer: Virtualizer? = null
    private var nativeBassBoost: BassBoost? = null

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

        AsyncFunction("recognizeWithShazam") Coroutine { ->
            withContext(Dispatchers.IO) {
                ViyaShazamRecognizer.captureAndRecognize()
            }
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

        AsyncFunction("setNativeEqualizer") { gainsDb: List<Double> ->
            applyNativeEqualizer(gainsDb)
        }

        AsyncFunction("setNativeSpatialSurround") { enabled: Boolean ->
            applyNativeSpatial(enabled)
        }

        AsyncFunction("startVoiceSearch") Coroutine { ->
            val activity = appContext.currentActivity ?: return@Coroutine null
            val deferred = CompletableDeferred<String?>()
            speechPending?.cancel()
            speechPending = deferred
            val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                putExtra(RecognizerIntent.EXTRA_PROMPT, "Say a song, artist, or album")
            }
            withContext(Dispatchers.Main) {
                runCatching { activity.startActivityForResult(intent, speechRequestCode) }
                    .onFailure {
                        speechPending = null
                        deferred.complete(null)
                    }
            }
            withTimeoutOrNull(30_000L) { deferred.await() }
        }

        OnActivityResult { _, payload ->
            if (payload.requestCode == speechRequestCode) {
                val matches = payload.data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)
                val text = matches?.firstOrNull()
                speechPending?.complete(text)
                speechPending = null
            }
        }

        OnDestroy {
            releaseAudioEffects()
            disconnect()
        }
    }

    private fun applyNativeEqualizer(gainsDb: List<Double>): Boolean {
        return try {
            val eq = nativeEqualizer ?: Equalizer(0, 0).also { nativeEqualizer = it }
            val numBands = eq.numberOfBands.toInt()
            if (numBands <= 0) return false
            val range = eq.bandLevelRange
            val minMb = range[0].toInt()
            val maxMb = range[1].toInt()
            val isFlat = gainsDb.all { kotlin.math.abs(it) < 0.05 }
            eq.enabled = !isFlat
            if (!isFlat) {
                // Map our 10 bands (32..16000Hz) proportionally across device hardware EQ bands
                for (b in 0 until numBands) {
                    val mappedIdx = if (numBands == 1) 0 else ((b.toDouble() / (numBands - 1)) * (gainsDb.size - 1)).toInt().coerceIn(0, gainsDb.size - 1)
                    val mb = (gainsDb[mappedIdx] * 100.0).toInt().coerceIn(minMb, maxMb)
                    eq.setBandLevel(b.toShort(), mb.toShort())
                }
            }
            true
        } catch (t: Throwable) {
            Log.w("ViyaPoToken", "Native Equalizer unavailable: ${t.message}")
            false
        }
    }

    private fun applyNativeSpatial(enabled: Boolean): Boolean {
        return try {
            val virt = nativeVirtualizer ?: Virtualizer(0, 0).also { nativeVirtualizer = it }
            if (virt.strengthSupported) {
                virt.setStrength(if (enabled) 850.toShort() else 0.toShort())
            }
            virt.enabled = enabled

            val bass = nativeBassBoost ?: BassBoost(0, 0).also { nativeBassBoost = it }
            if (bass.strengthSupported) {
                bass.setStrength(if (enabled) 280.toShort() else 0.toShort())
            }
            bass.enabled = enabled
            true
        } catch (t: Throwable) {
            Log.w("ViyaPoToken", "Native Spatializer unavailable: ${t.message}")
            false
        }
    }

    private fun releaseAudioEffects() {
        runCatching { nativeEqualizer?.release() }
        runCatching { nativeVirtualizer?.release() }
        runCatching { nativeBassBoost?.release() }
        nativeEqualizer = null
        nativeVirtualizer = null
        nativeBassBoost = null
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
