package expo.modules.viyapotoken

import android.annotation.SuppressLint
import android.content.Context
import android.os.Looper
import android.util.Base64
import android.webkit.JavascriptInterface
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebChromeClient
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.annotation.MainThread
import kotlinx.coroutines.CancellableContinuation
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.CoroutineExceptionHandler
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.MainScope
import kotlinx.coroutines.NonCancellable
import kotlinx.coroutines.TimeoutCancellationException
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeout
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicLong
import kotlin.coroutines.resume
import kotlin.coroutines.resumeWithException

class PoTokenException(message: String) : Exception(message)

@SuppressLint("SetJavaScriptEnabled")
internal class BotGuardPoTokenMinter private constructor(
    private val webView: WebView,
    private val visitorData: String,
    private val initialization: CancellableContinuation<BotGuardPoTokenMinter>,
) {
    private val scope = MainScope()
    private val initializationCompleted = AtomicBoolean(false)
    private val requestCounter = AtomicLong()
    private val pendingTokens = ConcurrentHashMap<String, CancellableContinuation<String>>()
    private val exceptionHandler = CoroutineExceptionHandler { _, error -> failInitialization(error) }

    val userAgent: String = webView.settings.userAgentString

    @Volatile
    var expiresAtMs = Long.MAX_VALUE
        private set

    @Volatile
    private var closed = false

    @Volatile
    var isDead = false
        private set

    init {
        webView.settings.apply {
            javaScriptEnabled = true
            blockNetworkLoads = true
            allowFileAccess = false
            allowContentAccess = false
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            javaScriptCanOpenWindowsAutomatically = false
            setSupportMultipleWindows(false)
        }
        webView.addJavascriptInterface(this, JS_INTERFACE)
        webView.webChromeClient = WebChromeClient()
        webView.webViewClient = object : WebViewClient() {
            override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                isDead = true
                val error = PoTokenException("BotGuard WebView renderer exited")
                failInitialization(error)
                failPendingTokens(error)
                return true
            }
        }
    }

    val isExpired: Boolean
        get() = System.currentTimeMillis() >= expiresAtMs

    private fun initialize() {
        scope.launch(exceptionHandler) {
            val html = withContext(Dispatchers.IO) {
                webView.context.assets.open(ASSET_NAME).bufferedReader().use { it.readText() }
            }
            val data = html.replaceFirst("</script>", "\n$JS_INTERFACE.downloadAndRunBotguard()</script>")
            webView.loadDataWithBaseURL("https://www.youtube.com", data, "text/html", "utf-8", null)
        }
    }

    @JavascriptInterface
    fun downloadAndRunBotguard() {
        scope.launch(exceptionHandler) {
            val attBody = JSONObject().apply {
                put("context", JSONObject().apply {
                    put("client", JSONObject().apply {
                        put("clientName", "WEB")
                        put("clientVersion", "2.20250310.01.00")
                        put("hl", "en")
                        put("gl", "US")
                        put("visitorData", visitorData)
                    })
                })
                put("engagementType", "ENGAGEMENT_TYPE_UNBOUND")
            }.toString()

            val attJson = withContext(Dispatchers.IO) {
                val req = Request.Builder()
                    .url(ATT_GET_URL)
                    .header("User-Agent", userAgent)
                    .header("Content-Type", "application/json")
                    .header("X-Goog-Visitor-Id", visitorData)
                    .post(attBody.toRequestBody("application/json".toMediaType()))
                    .build()
                httpClient.newCall(req).execute().use { res ->
                    if (!res.isSuccessful) throw PoTokenException("att/get failed HTTP ${res.code}")
                    JSONObject(res.body?.string() ?: throw PoTokenException("Empty att/get response"))
                }
            }

            val bgChallenge = attJson.optJSONObject("bgChallenge")
                ?: throw PoTokenException("Missing bgChallenge")
            val program = bgChallenge.optString("program")
            val globalName = bgChallenge.optString("globalName")
            val rawInterpreterUrl = bgChallenge.optJSONObject("interpreterUrl")
                ?.optString("privateDoNotAccessOrElseTrustedResourceUrlWrappedValue")
                ?: ""
            if (program.isBlank() || globalName.isBlank() || rawInterpreterUrl.isBlank()) {
                throw PoTokenException("Incomplete bgChallenge")
            }

            val interpreterUrl = if (rawInterpreterUrl.startsWith("//")) {
                "https:$rawInterpreterUrl"
            } else {
                rawInterpreterUrl
            }
            if (!interpreterUrl.startsWith("https://www.google.com/js/") &&
                !interpreterUrl.startsWith("https://www.gstatic.com/")
            ) {
                throw PoTokenException("Untrusted interpreter URL")
            }

            val interpreterJs = withContext(Dispatchers.IO) {
                val req = Request.Builder()
                    .url(interpreterUrl)
                    .header("User-Agent", userAgent)
                    .get()
                    .build()
                httpClient.newCall(req).execute().use { res ->
                    if (!res.isSuccessful) throw PoTokenException("Interpreter failed HTTP ${res.code}")
                    res.body?.string() ?: throw PoTokenException("Empty interpreter")
                }
            }

            val challengeJson = JSONObject().apply {
                put("globalName", globalName)
                put("program", program)
                put("interpreterJavascript", JSONObject().apply {
                    put("privateDoNotAccessOrElseSafeScriptWrappedValue", interpreterJs)
                })
            }.toString()

            withContext(Dispatchers.Main) {
                webView.evaluateJavascript(
                    """
                    try {
                        const data = $challengeJson;
                        runBotGuard(data).then(function(result) {
                            globalThis.webPoSignalOutput = result.webPoSignalOutput;
                            $JS_INTERFACE.onRunBotguardResult(result.botguardResponse);
                        }).catch(function(error) {
                            $JS_INTERFACE.onJsInitializationError(String(error));
                        });
                    } catch (error) {
                        $JS_INTERFACE.onJsInitializationError(String(error));
                    }
                    """.trimIndent(),
                    null
                )
            }
        }
    }

    @JavascriptInterface
    fun onRunBotguardResult(botguardResponse: String) {
        scope.launch(exceptionHandler) {
            val payload = JSONArray().apply {
                put(REQUEST_KEY)
                put(botguardResponse)
            }.toString()

            val responseBody = withContext(Dispatchers.IO) {
                val req = Request.Builder()
                    .url(GENERATE_IT_URL)
                    .header("User-Agent", userAgent)
                    .header("Accept", "application/json")
                    .header("Content-Type", "application/json+protobuf")
                    .header("x-goog-api-key", GOOGLE_API_KEY)
                    .header("x-user-agent", "grpc-web-javascript/0.1")
                    .post(payload.toRequestBody("application/json+protobuf".toMediaType()))
                    .build()
                httpClient.newCall(req).execute().use { res ->
                    if (!res.isSuccessful) throw PoTokenException("GenerateIT failed HTTP ${res.code}")
                    res.body?.string() ?: throw PoTokenException("Empty GenerateIT response")
                }
            }

            val arr = JSONArray(responseBody)
            val integrityToken = arr.optString(0)
            if (integrityToken.isBlank()) throw PoTokenException("Empty integrity token")
            val lifetimeSec = arr.optLong(1, 43200L)
            expiresAtMs = System.currentTimeMillis() + (lifetimeSec - EXPIRY_MARGIN_SECONDS).coerceAtLeast(60L) * 1000L
            val tokenJs = JSONObject.quote(integrityToken)

            withContext(Dispatchers.Main) {
                webView.evaluateJavascript(
                    """
                    try {
                        globalThis.integrityToken = $tokenJs;
                        createPoTokenMinter(webPoSignalOutput, integrityToken).then(function() {
                            $JS_INTERFACE.onMinterCreated();
                        }).catch(function(error) {
                            $JS_INTERFACE.onJsInitializationError(String(error));
                        });
                    } catch (error) {
                        $JS_INTERFACE.onJsInitializationError(String(error));
                    }
                    """.trimIndent(),
                    null
                )
            }
        }
    }

    @JavascriptInterface
    fun onJsInitializationProgress(stage: String) {
        // Progress hook expected by po_token.html
    }

    @JavascriptInterface
    fun onMinterCreated() {
        if (initializationCompleted.compareAndSet(false, true) && initialization.isActive) {
            initialization.resume(this)
        }
    }

    @JavascriptInterface
    fun onJsInitializationError(error: String) {
        failInitialization(PoTokenException("BotGuard JS init failed: $error"))
    }

    suspend fun generate(identifier: String): String {
        if (closed || isDead || isExpired) throw PoTokenException("BotGuard minter unavailable")
        val requestKey = "${requestCounter.incrementAndGet()}"
        val identifierBytes = identifier.toByteArray(Charsets.UTF_8)
        val u8Literal = identifierBytes.joinToString(prefix = "new Uint8Array([", postfix = "])") {
            (it.toInt() and 0xFF).toString()
        }
        return try {
            withTimeout(GENERATE_TIMEOUT_MS) {
                withContext(Dispatchers.Main) {
                    suspendCancellableCoroutine { continuation ->
                        pendingTokens[requestKey] = continuation
                        continuation.invokeOnCancellation { pendingTokens.remove(requestKey) }
                        webView.evaluateJavascript(
                            """
                            (function() {
                                const requestKey = "$requestKey";
                                try {
                                    obtainPoToken($u8Literal).then(function(token) {
                                        $JS_INTERFACE.onTokenResult(requestKey, token.join(","));
                                    }).catch(function(error) {
                                        $JS_INTERFACE.onTokenError(requestKey, String(error));
                                    });
                                } catch (error) {
                                    $JS_INTERFACE.onTokenError(requestKey, String(error));
                                }
                            })();
                            """.trimIndent(),
                            null
                        )
                    }
                }
            }
        } catch (error: TimeoutCancellationException) {
            isDead = true
            pendingTokens.remove(requestKey)
            throw PoTokenException("BotGuard token generation timed out")
        }
    }

    @JavascriptInterface
    fun onTokenResult(requestKey: String, tokenBytes: String) {
        val continuation = pendingTokens.remove(requestKey) ?: return
        runCatching {
            val bytes = tokenBytes.split(",").map { it.trim().toInt().toByte() }.toByteArray()
            Base64.encodeToString(bytes, Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
        }.onSuccess {
            continuation.resume(it)
        }.onFailure {
            continuation.resumeWithException(it)
        }
    }

    @JavascriptInterface
    fun onTokenError(requestKey: String, error: String) {
        pendingTokens.remove(requestKey)?.resumeWithException(PoTokenException(error))
    }

    private fun failInitialization(error: Throwable) {
        close()
        if (initializationCompleted.compareAndSet(false, true) && initialization.isActive) {
            initialization.resumeWithException(error)
        }
    }

    private fun failPendingTokens(error: Throwable) {
        pendingTokens.values.forEach { continuation ->
            if (continuation.isActive) continuation.resumeWithException(error)
        }
        pendingTokens.clear()
    }

    fun close() {
        if (closed) return
        closed = true
        scope.cancel()
        failPendingTokens(PoTokenException("BotGuard minter closed"))
        if (Looper.myLooper() == Looper.getMainLooper()) {
            destroyWebView()
        } else {
            webView.post { destroyWebView() }
        }
    }

    @MainThread
    private fun destroyWebView() {
        runCatching {
            webView.loadUrl("about:blank")
            webView.removeJavascriptInterface(JS_INTERFACE)
            webView.removeAllViews()
            webView.destroy()
        }
    }

    companion object {
        private const val ASSET_NAME = "po_token.html"
        private const val JS_INTERFACE = "PoTokenBridge"
        private const val REQUEST_KEY = "O43z0dpjhgX20SCx4KAo"
        private const val ATT_GET_URL = "https://www.youtube.com/youtubei/v1/att/get?prettyPrint=false"
        private const val GENERATE_IT_URL = "https://www.youtube.com/api/jnn/v1/GenerateIT"
        private const val GOOGLE_API_KEY = "AIzaSyDyT5W0Jh49F30Pqqtyfdf7pDLFKLJoAnw"
        private const val INITIALIZATION_TIMEOUT_MS = 17_000L
        private const val GENERATE_TIMEOUT_MS = 5_000L
        private const val EXPIRY_MARGIN_SECONDS = 600L

        private val httpClient = OkHttpClient.Builder()
            .connectTimeout(12, TimeUnit.SECONDS)
            .readTimeout(12, TimeUnit.SECONDS)
            .followRedirects(false)
            .followSslRedirects(false)
            .build()

        suspend fun create(context: Context, visitorData: String): BotGuardPoTokenMinter {
            var created: BotGuardPoTokenMinter? = null
            try {
                return withTimeout(INITIALIZATION_TIMEOUT_MS) {
                    withContext(Dispatchers.Main) {
                        suspendCancellableCoroutine { continuation ->
                            BotGuardPoTokenMinter(
                                WebView(context.applicationContext),
                                visitorData,
                                continuation
                            ).also { minter ->
                                created = minter
                                continuation.invokeOnCancellation { minter.close() }
                                minter.initialize()
                            }
                        }
                    }
                }
            } catch (error: Throwable) {
                withContext(NonCancellable + Dispatchers.Main) {
                    created?.close()
                }
                throw error
            }
        }
    }
}
