package expo.modules.viyapotoken

import android.app.Service
import android.content.Intent
import android.os.Bundle
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.Message
import android.os.Messenger
import android.util.Log
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.MainScope
import kotlinx.coroutines.cancel
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch

class PoTokenService : Service() {
    private val sessions = mutableMapOf<String, Session>()

    override fun onCreate() {
        super.onCreate()
        if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.P) {
            runCatching { android.webkit.WebView.setDataDirectorySuffix("potoken") }
        }
    }

    override fun onBind(intent: Intent): IBinder =
        Session().also { sessions[intent.action ?: "default"] = it }.messenger.binder

    override fun onUnbind(intent: Intent): Boolean {
        sessions.remove(intent.action ?: "default")?.close()
        return false
    }

    override fun onDestroy() {
        sessions.values.forEach(Session::close)
        sessions.clear()
        super.onDestroy()
    }

    private inner class Session {
        private val scope = MainScope()
        private var minter: BotGuardPoTokenMinter? = null
        private var visitorData: String? = null
        private var playerRequestToken: String? = null
        private var busy = false
        val messenger = Messenger(Handler(Looper.getMainLooper(), ::handleMessage))

        private fun handleMessage(message: Message): Boolean {
            if (message.what != PoTokenIpc.MINT) return false
            val replyTo = message.replyTo ?: return true
            val requestId = message.arg1
            val data = message.data
            val requestedVisitor = data.getString(PoTokenIpc.VISITOR_DATA) ?: return true
            val videoId = data.getString(PoTokenIpc.VIDEO_ID) ?: return true

            fun reply(response: Bundle) {
                runCatching {
                    replyTo.send(
                        Message.obtain(null, PoTokenIpc.MINT, requestId, 0).apply {
                            this.data = response
                        }
                    )
                }
            }

            if (busy) {
                reply(Bundle().apply { putString(PoTokenIpc.FAILURE_STAGE, "busy") })
                return true
            }
            busy = true
            scope.launch {
                val response = Bundle()
                var stage = "initialization"
                try {
                    if (minter?.let { it.isDead || it.isExpired } != false || visitorData != requestedVisitor) {
                        minter?.close()
                        minter = null
                        playerRequestToken = null
                        visitorData = requestedVisitor
                        minter = BotGuardPoTokenMinter.create(this@PoTokenService, requestedVisitor)
                    }
                    val activeMinter = requireNotNull(minter)
                    stage = "session-token"
                    val sessionToken = playerRequestToken ?: activeMinter.generate(requestedVisitor).also {
                        playerRequestToken = it
                    }
                    stage = "video-token"
                    val videoToken = activeMinter.generate(videoId)
                    response.putString(PoTokenIpc.PLAYER_TOKEN, sessionToken)
                    response.putString(PoTokenIpc.VIDEO_TOKEN, videoToken)
                    response.putString(PoTokenIpc.VISITOR_DATA, requestedVisitor)
                    response.putString(PoTokenIpc.USER_AGENT, activeMinter.userAgent)
                    response.putLong(PoTokenIpc.EXPIRES_AT, activeMinter.expiresAtMs)
                    Log.d("ViyaPoToken", "Minted PoToken for videoId=$videoId")
                } catch (error: Exception) {
                    if (error is CancellationException && !scope.isActive) throw error
                    Log.e("ViyaPoToken", "PoToken mint failed at stage=$stage: ${error.message}", error)
                    response.putString(PoTokenIpc.FAILURE_STAGE, stage)
                    resetMinter()
                } finally {
                    busy = false
                }
                reply(response)
            }
            return true
        }

        private fun resetMinter() {
            minter?.close()
            minter = null
            playerRequestToken = null
            visitorData = null
        }

        fun close() {
            scope.cancel()
            resetMinter()
        }
    }
}

internal object PoTokenIpc {
    const val MINT = 1
    const val VIDEO_ID = "videoId"
    const val VISITOR_DATA = "visitorData"
    const val PLAYER_TOKEN = "playerRequestToken"
    const val VIDEO_TOKEN = "streamingDataToken"
    const val USER_AGENT = "userAgent"
    const val EXPIRES_AT = "expiresAtMs"
    const val FAILURE_STAGE = "failureStage"
}
