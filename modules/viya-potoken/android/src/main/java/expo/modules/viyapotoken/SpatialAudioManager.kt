package expo.modules.viyapotoken

import android.content.Context
import android.media.AudioDeviceCallback
import android.media.AudioDeviceInfo
import android.media.AudioManager
import android.media.audiofx.BassBoost
import android.media.audiofx.DynamicsProcessing
import android.media.audiofx.EnvironmentalReverb
import android.media.audiofx.Equalizer
import android.media.audiofx.LoudnessEnhancer
import android.media.audiofx.Virtualizer
import android.os.Build
import android.util.Log

/**
 * Manages Android native 3D Spatial Audio effects & automatic headphone/speaker detection.
 * Automatically bypasses spatialization when playing through built-in mono/phone speakers.
 */
object SpatialAudioManager {
    private const val TAG = "ViyaSpatialAudio"

    private var virtualizer: Virtualizer? = null
    private var reverb: EnvironmentalReverb? = null
    private var bassBoost: BassBoost? = null
    private var equalizer: Equalizer? = null
    private var preampEnhancer: LoudnessEnhancer? = null
    private var dynamicsProcessing: DynamicsProcessing? = null
    private var deviceCallbackRegistered = false
    private var activeSessionId: Int = 0
    private var appContextRef: Context? = null

    @Volatile var eqEnabled: Boolean = false
    @Volatile var eqPreampDb: Float = 0f
    @Volatile var eqBandsDb: FloatArray = floatArrayOf(0f, 0f, 0f, 0f, 0f)

    @Volatile var enabled: Boolean = false
    @Volatile var abBypass: Boolean = false
    @Volatile var preset: String = "music"
    @Volatile var width: Float = 0.72f
    @Volatile var height: Float = 0.58f
    @Volatile var roomSize: Float = 0.32f
    @Volatile var bass: Float = 0.55f

    val processor = SpatialAudioProcessor()

    fun isHeadphonesConnected(context: Context): Boolean {
        val am = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return false
        val outputs = am.getDevices(AudioManager.GET_DEVICES_OUTPUTS)
        for (dev in outputs) {
            when (dev.type) {
                AudioDeviceInfo.TYPE_WIRED_HEADSET,
                AudioDeviceInfo.TYPE_WIRED_HEADPHONES,
                AudioDeviceInfo.TYPE_BLUETOOTH_A2DP,
                AudioDeviceInfo.TYPE_USB_HEADSET,
                AudioDeviceInfo.TYPE_USB_DEVICE -> return true
                else -> {
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                        if (dev.type == AudioDeviceInfo.TYPE_BLE_HEADSET ||
                            dev.type == AudioDeviceInfo.TYPE_BLE_SPEAKER
                        ) {
                            return true
                        }
                    }
                }
            }
        }
        return false
    }

    private fun ensureDeviceCallback(context: Context) {
        if (deviceCallbackRegistered) return
        val am = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return
        deviceCallbackRegistered = true
        am.registerAudioDeviceCallback(object : AudioDeviceCallback() {
            override fun onAudioDevicesAdded(addedDevices: Array<out AudioDeviceInfo>?) {
                applyEffects(context)
            }

            override fun onAudioDevicesRemoved(removedDevices: Array<out AudioDeviceInfo>?) {
                applyEffects(context)
            }
        }, null)
    }

    fun attachSession(context: Context, sessionId: Int) {
        this.appContextRef = context.applicationContext
        if (sessionId <= 0 || sessionId == activeSessionId) return
        activeSessionId = sessionId
        releaseEffects()
        ensureDeviceCallback(context.applicationContext)
        applyEffects(context.applicationContext)
        applyEqualizer()
    }

    @Synchronized
    private fun releaseEffects() {
        try { virtualizer?.release() } catch (_: Throwable) {}
        try { bassBoost?.release() } catch (_: Throwable) {}
        try { reverb?.release() } catch (_: Throwable) {}
        try { equalizer?.release() } catch (_: Throwable) {}
        try { preampEnhancer?.release() } catch (_: Throwable) {}
        try { if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) dynamicsProcessing?.release() } catch (_: Throwable) {}
        virtualizer = null
        bassBoost = null
        reverb = null
        equalizer = null
        preampEnhancer = null
        dynamicsProcessing = null
    }

    fun configure(
        context: Context,
        enabled: Boolean,
        abBypass: Boolean,
        preset: String,
        width: Float,
        height: Float,
        roomSize: Float,
        bass: Float
    ) {
        this.appContextRef = context.applicationContext
        this.enabled = enabled
        this.abBypass = abBypass
        this.preset = preset
        this.width = width.coerceIn(0f, 1f)
        this.height = height.coerceIn(0f, 1f)
        this.roomSize = roomSize.coerceIn(0f, 1f)
        this.bass = bass.coerceIn(0f, 1f)

        ensureDeviceCallback(context.applicationContext)
        applyEffects(context.applicationContext)
    }

    fun configureEqualizer(
        enabled: Boolean,
        preampDb: Float,
        bandsDb: List<Double>
    ) {
        this.eqEnabled = enabled
        this.eqPreampDb = preampDb.coerceIn(-12f, 12f)
        val arr = FloatArray(5) { idx ->
            (bandsDb.getOrNull(idx)?.toFloat() ?: 0f).coerceIn(-12f, 12f)
        }
        this.eqBandsDb = arr
        applyEqualizer()
    }

    @Synchronized
    private fun applyEqualizer() {
        try {
            if (eqEnabled) {
                if (equalizer == null) {
                    equalizer = Equalizer(0, activeSessionId)
                }
                equalizer?.let { eq ->
                    val numBands = eq.numberOfBands.toInt()
                    val range = eq.bandLevelRange // millibels e.g. [-1500, 1500]
                    val minMb = range[0].toInt()
                    val maxMb = range[1].toInt()
                    val targetCentersHz = floatArrayOf(60f, 230f, 910f, 3600f, 14000f)

                    for (b in 0 until numBands) {
                        val centerHz = eq.getCenterFreq(b.toShort()) / 1000f
                        // Find closest of our 5 bands
                        var bestIdx = 0
                        var bestDist = Float.MAX_VALUE
                        for (i in targetCentersHz.indices) {
                            val dist = kotlin.math.abs(centerHz - targetCentersHz[i])
                            if (dist < bestDist) {
                                bestDist = dist
                                bestIdx = i
                            }
                        }
                        val db = eqBandsDb.getOrElse(bestIdx) { 0f }
                        val mb = (db * 100f).toInt().coerceIn(minMb, maxMb).toShort()
                        eq.setBandLevel(b.toShort(), mb)
                    }
                    eq.enabled = true
                }

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.KITKAT) {
                    if (preampEnhancer == null) {
                        preampEnhancer = LoudnessEnhancer(activeSessionId)
                    }
                    preampEnhancer?.let { le ->
                        val gainMb = (eqPreampDb * 100f).toInt().coerceIn(-1200, 1200)
                        le.setTargetGain(gainMb)
                        le.enabled = kotlin.math.abs(eqPreampDb) > 0.1f
                    }
                }
            } else {
                equalizer?.enabled = false
                preampEnhancer?.enabled = false
            }
        } catch (t: Throwable) {
            Log.w(TAG, "Equalizer session 0 unavailable: ${t.message}")
        }
    }

    fun getStatus(context: Context): Map<String, Any> {
        val headphones = isHeadphonesConnected(context)
        val bypassed = enabled && !headphones
        return mapOf(
            "isHeadphones" to headphones,
            "bypassedForSpeaker" to bypassed,
            "enabled" to enabled,
            "abBypass" to abBypass,
            "preset" to preset
        )
    }

    @Synchronized
    private fun applyEffects(context: Context) {
        val headphones = isHeadphonesConnected(context)
        val shouldProcess = enabled && !abBypass && headphones

        processor.enabled = enabled
        processor.abBypass = abBypass
        processor.width = width
        processor.height = height
        processor.roomSize = roomSize
        processor.bass = bass
        processor.speakerBypass = !headphones

        try {
            if (shouldProcess) {
                if (virtualizer == null) {
                    virtualizer = Virtualizer(0, activeSessionId).apply {
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                            forceVirtualizationMode(Virtualizer.VIRTUALIZATION_MODE_BINAURAL)
                        }
                    }
                }
                virtualizer?.let { v ->
                    if (v.strengthSupported) {
                        val strength = ((0.40f + width * 0.60f) * 1000f).toInt().coerceIn(0, 1000).toShort()
                        v.setStrength(strength)
                    }
                    v.enabled = true
                }

                if (bassBoost == null) {
                    bassBoost = BassBoost(0, activeSessionId)
                }
                bassBoost?.let { b ->
                    if (b.strengthSupported) {
                        val strength = (bass * 750f).toInt().coerceIn(0, 1000).toShort()
                        b.setStrength(strength)
                    }
                    b.enabled = true
                }

                if (reverb == null) {
                    reverb = EnvironmentalReverb(0, activeSessionId)
                }
                reverb?.let { r ->
                    val level = (-1600 + (roomSize * 1200f).toInt()).coerceIn(-9000, 0).toShort()
                    val decayMs = (240 + (roomSize * 850f).toInt()).coerceIn(100, 2000)
                    r.reverbLevel = level
                    r.decayTime = decayMs
                    r.diffusion = (650 + (height * 350f).toInt()).coerceIn(0, 1000).toShort()
                    r.density = 750.toShort()
                    r.enabled = roomSize > 0.05f
                }

                // Android 9+ DynamicsProcessing for unmistakable spatial height/air/bass shaping + limiter
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                    applySpatialDynamicsProcessing(true)
                }
            } else {
                virtualizer?.enabled = false
                bassBoost?.enabled = false
                reverb?.enabled = false
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                    applySpatialDynamicsProcessing(false)
                }
            }
        } catch (t: Throwable) {
            Log.w(TAG, "AudioEffect session $activeSessionId error: ${t.message}")
        }
    }

    @androidx.annotation.RequiresApi(Build.VERSION_CODES.P)
    private fun applySpatialDynamicsProcessing(active: Boolean) {
        try {
            if (!active) {
                dynamicsProcessing?.enabled = false
                return
            }
            if (dynamicsProcessing == null) {
                val cfg = DynamicsProcessing.Config.Builder(
                    DynamicsProcessing.VARIANT_FAVOR_FREQUENCY_RESOLUTION,
                    2,
                    true, 5,
                    true, 5,
                    true, 5,
                    true
                ).build()
                dynamicsProcessing = DynamicsProcessing(0, activeSessionId, cfg)
            }
            val dp = dynamicsProcessing ?: return
            // Shape 5 bands: 90Hz (bass), 300Hz (warmth), 1.2kHz (vocal clarity), 4.5kHz (presence), 12kHz (height air)
            val freqs = floatArrayOf(90f, 300f, 1200f, 4500f, 12000f)
            val gains = floatArrayOf(
                (bass - 0.35f) * 8.0f,
                -1.2f * roomSize,
                1.5f,
                (height - 0.3f) * 5.0f,
                (height - 0.25f) * 6.5f
            )
            for (ch in 0 until 2) {
                val eq = dp.getPreEqByChannelIndex(ch)
                eq.isEnabled = true
                for (i in freqs.indices) {
                    val band = eq.getBand(i)
                    band.isEnabled = true
                    band.cutoffFrequency = freqs[i]
                    band.gain = gains[i]
                    eq.setBand(i, band)
                }
                dp.setPreEqByChannelIndex(ch, eq)

                val limiter = dp.getLimiterByChannelIndex(ch)
                limiter.isEnabled = true
                limiter.threshold = -1.5f
                limiter.ratio = 10f
                limiter.attackTime = 1f
                limiter.releaseTime = 60f
                dp.setLimiterByChannelIndex(ch, limiter)
            }
            dp.enabled = true
        } catch (t: Throwable) {
            Log.w(TAG, "DynamicsProcessing unavailable: ${t.message}")
        }
    }
}
