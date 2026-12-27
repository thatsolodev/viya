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
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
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
    private var speechRecognizer: SpeechRecognizer? = null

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

        Events("onVoicePartial", "onVoiceResult", "onVoiceError")

        View(ViyaCursiveView::class) {
            Prop("strokeColor") { view: ViyaCursiveView, hex: String ->
                view.setStrokeColorHex(hex)
            }
            Prop("accentColor") { view: ViyaCursiveView, hex: String ->
                view.setAccentColorHex(hex)
            }
        }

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

        AsyncFunction("configureSpatialAudio") {
            enabled: Boolean,
            abBypass: Boolean,
            preset: String,
            width: Double,
            height: Double,
            roomSize: Double,
            bass: Double,
            ->
            val context = appContext.reactContext ?: return@AsyncFunction false
            SpatialAudioManager.configure(
                context = context,
                enabled = enabled,
                abBypass = abBypass,
                preset = preset,
                width = width.toFloat(),
                height = height.toFloat(),
                roomSize = roomSize.toFloat(),
                bass = bass.toFloat()
            )
            true
        }

        AsyncFunction("getSpatialAudioStatus") {
            val context = appContext.reactContext ?: return@AsyncFunction null
            SpatialAudioManager.getStatus(context)
        }

        AsyncFunction("configureEqualizer") {
            enabled: Boolean,
            preampDb: Double,
            bandsDb: List<Double>,
            ->
            SpatialAudioManager.configureEqualizer(
                enabled = enabled,
                preampDb = preampDb.toFloat(),
                bandsDb = bandsDb
            )
            true
        }

        AsyncFunction("attachAudioSession") Coroutine { playerRef: Any ->
            val context = appContext.reactContext ?: return@Coroutine 0
            withContext(Dispatchers.Main) {
                try {
                    val target = (playerRef as? expo.modules.kotlin.sharedobjects.SharedRef<*>)?.ref
                        ?: playerRef
                    val method = target.javaClass.getMethod("getAudioSessionId")
                    val sessionId = (method.invoke(target) as? Int) ?: 0
                    if (sessionId > 0) {
                        SpatialAudioManager.attachSession(context, sessionId)
                    }
                    sessionId
                } catch (_: Throwable) {
                    0
                }
            }
        }

        AsyncFunction("startVoiceSearch") {
            val context = appContext.reactContext ?: return@AsyncFunction false
            Handler(Looper.getMainLooper()).post {
                if (!SpeechRecognizer.isRecognitionAvailable(context)) {
                    sendEvent("onVoiceError", mapOf("message" to "Voice recognition unavailable on this device"))
                    return@post
                }
                try {
                    speechRecognizer?.destroy()
                } catch (_: Throwable) {}
                val recognizer = SpeechRecognizer.createSpeechRecognizer(context)
                speechRecognizer = recognizer
                recognizer.setRecognitionListener(object : RecognitionListener {
                    override fun onReadyForSpeech(params: Bundle?) {}
                    override fun onBeginningOfSpeech() {}
                    override fun onRmsChanged(rmsdB: Float) {}
                    override fun onBufferReceived(buffer: ByteArray?) {}
                    override fun onEndOfSpeech() {}
                    override fun onError(error: Int) {
                        val msg = when (error) {
                            SpeechRecognizer.ERROR_NO_MATCH -> "Didn't catch that. Tap mic and try again."
                            SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> "No speech heard. Try again."
                            SpeechRecognizer.ERROR_AUDIO -> "Microphone audio error."
                            SpeechRecognizer.ERROR_NETWORK, SpeechRecognizer.ERROR_NETWORK_TIMEOUT ->
                                "Network error during voice search."
                            else -> "Voice recognition failed ($error)."
                        }
                        sendEvent("onVoiceError", mapOf("message" to msg))
                    }
                    override fun onPartialResults(partialResults: Bundle?) {
                        val list = partialResults?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                        val raw = list?.firstOrNull().orEmpty()
                        val text = raw.replace(Regex("[.,!?;:।]+"), " ").replace(Regex("\\s+"), " ").trim()
                        if (text.isNotEmpty()) {
                            sendEvent("onVoicePartial", mapOf("text" to text))
                        }
                    }
                    override fun onResults(results: Bundle?) {
                        val list = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                        val raw = list?.firstOrNull().orEmpty()
                        val text = raw.replace(Regex("[.,!?;:।]+"), " ").replace(Regex("\\s+"), " ").trim()
                        if (text.isNotEmpty()) {
                            sendEvent("onVoiceResult", mapOf("text" to text))
                        } else {
                            sendEvent("onVoiceError", mapOf("message" to "Didn't catch that. Try again."))
                        }
                    }
                    override fun onEvent(eventType: Int, params: Bundle?) {}
                })
                val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                    putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                    putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
                    putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
                }
                recognizer.startListening(intent)
            }
            true
        }

        AsyncFunction("stopVoiceSearch") {
            Handler(Looper.getMainLooper()).post {
                try {
                    speechRecognizer?.stopListening()
                } catch (_: Throwable) {}
            }
            true
        }

        OnDestroy {
            try { speechRecognizer?.destroy() } catch (_: Throwable) {}
            speechRecognizer = null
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
