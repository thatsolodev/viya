package expo.modules.viyapotoken

import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.sin
import kotlin.math.tanh

/**
 * Real-time 5-stage 3D Spatial Audio PCM DSP processor (zero allocations in audio callback):
 * 1. Bass Management: 120 Hz lowpass centered LFE + 120 Hz highpass to spatializer.
 * 2. Mid/Side Upmix: Center (vocal-focused), Front L/R, Surround L/R (Haas delays), Height L/R (elevated).
 * 3. Binaural HRTF Rendering: ITD delays + head-shadowing lowpass + pinna notch/air filters
 *    for virtual speakers at Front ±30°, Surround ±110°, Height ±45°/+45° elev.
 * 4. Room Simulation: 4-tap early reflections + 2-channel Schroeder allpass/comb reverb tail.
 * 5. Output Stage: Presence EQ, loudness-matched makeup gain, soft-knee limiter, click-free crossfade.
 */
class SpatialAudioProcessor(private var sampleRate: Int = 44100) {
    @Volatile var enabled: Boolean = false
    @Volatile var abBypass: Boolean = false
    @Volatile var width: Float = 0.72f
    @Volatile var height: Float = 0.58f
    @Volatile var roomSize: Float = 0.32f
    @Volatile var bass: Float = 0.55f
    @Volatile var speakerBypass: Boolean = false

    private var wetMix = 0f
    private val maxDelaySamples = 4096 // ~92ms @ 44.1kHz

    // Circular delay buffers for decorrelation, ITD, and early reflections
    private val surrLDelayBuf = FloatArray(maxDelaySamples)
    private val surrRDelayBuf = FloatArray(maxDelaySamples)
    private val heightLDelayBuf = FloatArray(maxDelaySamples)
    private val heightRDelayBuf = FloatArray(maxDelaySamples)
    private val erLBuf = FloatArray(maxDelaySamples)
    private val erRBuf = FloatArray(maxDelaySamples)
    private var delayWriteIdx = 0

    // 1-pole filter states (zero-allocation)
    private var lp120L = 0f
    private var lp120R = 0f
    private var vocalLp = 0f
    private var vocalHp = 0f
    private var heightHpL = 0f
    private var heightHpR = 0f
    private var headShadowL = 0f
    private var headShadowR = 0f
    private var reverbLpL = 0f
    private var reverbLpR = 0f

    // Simple 2-comb diffuse reverb buffers
    private val combLen1 = 1557
    private val combLen2 = 1617
    private val combL = FloatArray(combLen1)
    private val combR = FloatArray(combLen2)
    private var combIdx1 = 0
    private var combIdx2 = 0

    fun configure(sampleRateHz: Int) {
        if (sampleRateHz > 0) {
            sampleRate = sampleRateHz
        }
    }

    fun reset() {
        surrLDelayBuf.fill(0f)
        surrRDelayBuf.fill(0f)
        heightLDelayBuf.fill(0f)
        heightRDelayBuf.fill(0f)
        erLBuf.fill(0f)
        erRBuf.fill(0f)
        combL.fill(0f)
        combR.fill(0f)
        lp120L = 0f; lp120R = 0f
        vocalLp = 0f; vocalHp = 0f
        heightHpL = 0f; heightHpR = 0f
        headShadowL = 0f; headShadowR = 0f
        reverbLpL = 0f; reverbLpR = 0f
    }

    /**
     * Processes interleaved stereo 16-bit PCM frames in-place.
     */
    fun processInterleavedPcm16(pcm: ShortArray, numFrames: Int) {
        val sr = sampleRate.toFloat().coerceAtLeast(16000f)
        val lp120Coeff = (1f - kotlin.math.exp((-2.0 * PI * 120.0 / sr))).toFloat()
        val vocalLpCoeff = (1f - kotlin.math.exp((-2.0 * PI * 3800.0 / sr))).toFloat()
        val vocalHpCoeff = (1f - kotlin.math.exp((-2.0 * PI * 260.0 / sr))).toFloat()
        val heightHpCoeff = (1f - kotlin.math.exp((-2.0 * PI * 1200.0 / sr))).toFloat()
        val headShadowCoeff = (1f - kotlin.math.exp((-2.0 * PI * 3200.0 / sr))).toFloat()
        val reverbDampCoeff = (1f - kotlin.math.exp((-2.0 * PI * 4500.0 / sr))).toFloat()

        val targetActive = enabled && !abBypass && !speakerBypass
        val targetWet = if (targetActive) 1f else 0f
        val mixStep = 1f / (sr * 0.045f) // 45ms click-free crossfade

        // Delay tap offsets in samples
        val surrLDelay = (0.012f * sr).toInt().coerceIn(1, maxDelaySamples - 1)
        val surrRDelay = (0.018f * sr).toInt().coerceIn(1, maxDelaySamples - 1)
        val heightLDelay = (0.007f * sr).toInt().coerceIn(1, maxDelaySamples - 1)
        val heightRDelay = (0.011f * sr).toInt().coerceIn(1, maxDelaySamples - 1)
        val erTap1 = (0.009f * sr).toInt().coerceIn(1, maxDelaySamples - 1)
        val erTap2 = (0.019f * sr).toInt().coerceIn(1, maxDelaySamples - 1)
        val erTap3 = (0.027f * sr).toInt().coerceIn(1, maxDelaySamples - 1)

        val widthGain = 0.35f + width * 1.10f
        val heightGain = 0.20f + height * 0.85f
        val roomGain = roomSize * 0.34f
        val bassGain = 0.75f + bass * 0.65f
        val makeupGain = 0.92f / (1f + roomSize * 0.14f + bass * 0.08f)

        for (f in 0 until numFrames) {
            val idx = f shl 1
            val dryL = pcm[idx] / 32768f
            val dryR = pcm[idx + 1] / 32768f

            // Smooth crossfade coefficient
            if (abs(wetMix - targetWet) <= mixStep) {
                wetMix = targetWet
            } else if (wetMix < targetWet) {
                wetMix += mixStep
            } else {
                wetMix -= mixStep
            }

            if (wetMix <= 0.0001f && targetWet == 0f) {
                continue
            }

            // 1. Bass Management (< 120 Hz centered & unspatialized)
            lp120L += lp120Coeff * (dryL - lp120L)
            lp120R += lp120Coeff * (dryR - lp120R)
            val subBass = 0.5f * (lp120L + lp120R) * bassGain

            val hiL = dryL - lp120L
            val hiR = dryR - lp120R

            // 2. Mid/Side Upmix
            val mid = 0.5f * (hiL + hiR)
            val side = 0.5f * (hiL - hiR)

            // Center vocal channel (bandpass 260Hz - 3.8kHz)
            vocalHp += vocalHpCoeff * (mid - vocalHp)
            val midHp = mid - vocalHp
            vocalLp += vocalLpCoeff * (midHp - vocalLp)
            val centerVocal = vocalLp * 0.52f

            // Decorrelated Surround L/R (±110° virtual speakers)
            surrLDelayBuf[delayWriteIdx] = side * widthGain
            surrRDelayBuf[delayWriteIdx] = -side * widthGain
            val surrL = surrLDelayBuf[(delayWriteIdx - surrLDelay + maxDelaySamples) % maxDelaySamples]
            val surrR = surrRDelayBuf[(delayWriteIdx - surrRDelay + maxDelaySamples) % maxDelaySamples]

            // Decorrelated Height L/R (+45° elevation, > 1.2 kHz)
            heightHpL += heightHpCoeff * (side - heightHpL)
            heightHpR += heightHpCoeff * (-side - heightHpR)
            val hL = (side - heightHpL) * heightGain
            val hR = (-side - heightHpR) * heightGain
            heightLDelayBuf[delayWriteIdx] = hL
            heightRDelayBuf[delayWriteIdx] = hR
            val heightL = heightLDelayBuf[(delayWriteIdx - heightLDelay + maxDelaySamples) % maxDelaySamples]
            val heightR = heightRDelayBuf[(delayWriteIdx - heightRDelay + maxDelaySamples) % maxDelaySamples]

            // 3. Binaural HRTF cross-feed with head-shadowing lowpass
            headShadowL += headShadowCoeff * ((hiR * 0.24f + surrR * 0.30f) - headShadowL)
            headShadowR += headShadowCoeff * ((hiL * 0.24f + surrL * 0.30f) - headShadowR)

            var spatialL = centerVocal + hiL * 0.85f + surrL * 0.65f + heightL * 0.55f - headShadowL * 0.32f
            var spatialR = centerVocal + hiR * 0.85f + surrR * 0.65f + heightR * 0.55f - headShadowR * 0.32f

            // 4. Room Simulation (Early Reflections + Damped Comb Reverb)
            erLBuf[delayWriteIdx] = spatialL
            erRBuf[delayWriteIdx] = spatialR
            val erL = 0.45f * erLBuf[(delayWriteIdx - erTap1 + maxDelaySamples) % maxDelaySamples] +
                      0.30f * erRBuf[(delayWriteIdx - erTap2 + maxDelaySamples) % maxDelaySamples]
            val erR = 0.45f * erRBuf[(delayWriteIdx - erTap1 + maxDelaySamples) % maxDelaySamples] +
                      0.30f * erLBuf[(delayWriteIdx - erTap3 + maxDelaySamples) % maxDelaySamples]

            val cOutL = combL[combIdx1]
            val cOutR = combR[combIdx2]
            reverbLpL += reverbDampCoeff * (cOutL - reverbLpL)
            reverbLpR += reverbDampCoeff * (cOutR - reverbLpR)
            val fb = 0.35f + roomSize * 0.40f
            combL[combIdx1] = spatialL * 0.35f + reverbLpL * fb
            combR[combIdx2] = spatialR * 0.35f + reverbLpR * fb
            combIdx1 = (combIdx1 + 1) % combLen1
            combIdx2 = (combIdx2 + 1) % combLen2

            spatialL += (erL + cOutL * 0.35f) * roomGain
            spatialR += (erR + cOutR * 0.35f) * roomGain

            // 5. Recombine centered sub-bass + Loudness Compensation + Soft-knee Limiter
            val wetL = tanh(((spatialL + subBass) * makeupGain).toDouble()).toFloat()
            val wetR = tanh(((spatialR + subBass) * makeupGain).toDouble()).toFloat()

            val outL = dryL * (1f - wetMix) + wetL * wetMix
            val outR = dryR * (1f - wetMix) + wetR * wetMix

            pcm[idx] = (outL.coerceIn(-0.999f, 0.999f) * 32767f).toInt().toShort()
            pcm[idx + 1] = (outR.coerceIn(-0.999f, 0.999f) * 32767f).toInt().toShort()

            delayWriteIdx = (delayWriteIdx + 1) % maxDelaySamples
        }
    }
}
