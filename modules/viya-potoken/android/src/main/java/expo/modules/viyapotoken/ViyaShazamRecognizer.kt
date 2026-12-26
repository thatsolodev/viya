package expo.modules.viyapotoken

import android.annotation.SuppressLint
import android.media.AudioFormat
import android.media.AudioRecord
import android.media.MediaRecorder
import android.util.Base64
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.UUID
import java.util.concurrent.TimeUnit
import java.util.zip.CRC32
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.ln
import kotlin.math.max
import kotlin.math.sin
import kotlin.random.Random

/**
 * Open-source Shazam audio-fingerprint recognizer adapted from YumaPlayer's shazamkit module.
 * Captures 16kHz mono PCM via Android AudioRecord, generates a DejaVu signature, and queries
 * Shazam's discovery endpoint without requiring any external API key.
 */
internal object ViyaShazamRecognizer {
    private const val SAMPLE_RATE_HZ = 16000
    private const val CAPTURE_SECONDS = 3.2

    private val httpClient = OkHttpClient.Builder()
        .connectTimeout(12, TimeUnit.SECONDS)
        .readTimeout(20, TimeUnit.SECONDS)
        .build()

    private val userAgents = listOf(
        "Dalvik/2.1.0 (Linux; U; Android 5.0.2; VS980 4G Build/LRX22G)",
        "Dalvik/2.1.0 (Linux; U; Android 5.1.1; SM-P905V Build/LMY47X)",
        "Dalvik/2.1.0 (Linux; U; Android 6.0.1; SM-G920F Build/MMB29K)",
    )

    @SuppressLint("MissingPermission")
    fun captureAndRecognize(): Map<String, String>? {
        val totalSamples = (SAMPLE_RATE_HZ * CAPTURE_SECONDS).toInt()
        val minBufBytes = AudioRecord.getMinBufferSize(
            SAMPLE_RATE_HZ,
            AudioFormat.CHANNEL_IN_MONO,
            AudioFormat.ENCODING_PCM_16BIT,
        )
        if (minBufBytes <= 0) return null

        val recorder = AudioRecord(
            MediaRecorder.AudioSource.MIC,
            SAMPLE_RATE_HZ,
            AudioFormat.CHANNEL_IN_MONO,
            AudioFormat.ENCODING_PCM_16BIT,
            maxOf(minBufBytes * 2, totalSamples * 2),
        )
        if (recorder.state != AudioRecord.STATE_INITIALIZED) {
            recorder.release()
            return null
        }

        val captured = ShortArray(totalSamples)
        var offset = 0
        try {
            recorder.startRecording()
            while (offset < totalSamples) {
                val read = recorder.read(captured, offset, minOf(1024, totalSamples - offset))
                if (read <= 0) break
                offset += read
            }
        } finally {
            try {
                recorder.stop()
            } catch (_: Throwable) {
            }
            recorder.release()
        }

        if (offset < SAMPLE_RATE_HZ) return null
        val samples = if (offset == captured.size) captured else captured.copyOf(offset)
        val generator = SignatureGenerator()
        generator.feed(samples)
        val sig = generator.buildUri()
        val durationMs = (samples.size * 1000L) / SAMPLE_RATE_HZ
        return queryShazam(sig, durationMs)
    }

    private fun queryShazam(signatureUri: String, sampleDurationMs: Long): Map<String, String>? {
        val timestamp = System.currentTimeMillis() / 1000L
        val uuid1 = UUID.randomUUID().toString().uppercase()
        val uuid2 = UUID.randomUUID().toString()

        val payload = JSONObject().apply {
            put("geolocation", JSONObject().apply {
                put("altitude", Random.nextDouble() * 400.0 + 100.0)
                put("latitude", Random.nextDouble() * 180.0 - 90.0)
                put("longitude", Random.nextDouble() * 360.0 - 180.0)
            })
            put("signature", JSONObject().apply {
                put("samplems", sampleDurationMs)
                put("timestamp", timestamp)
                put("uri", signatureUri)
            })
            put("timestamp", timestamp)
            put("timezone", "Asia/Kolkata")
        }

        val url = "https://amp.shazam.com/discovery/v5/en/US/android/-/tag/$uuid1/$uuid2" +
            "?sync=true&webv3=true&sampling=true&connected=&shazamapiversion=v3&sharehub=true&video=v3"

        val req = Request.Builder()
            .url(url)
            .header("User-Agent", userAgents.random())
            .header("Content-Language", "en_US")
            .post(payload.toString().toRequestBody("application/json".toMediaType()))
            .build()

        httpClient.newCall(req).execute().use { resp ->
            if (!resp.isSuccessful) return null
            val body = resp.body?.string() ?: return null
            val root = JSONObject(body)
            val track = root.optJSONObject("track") ?: return null
            val title = track.optString("title", "").trim()
            val artist = track.optString("subtitle", "").trim()
            if (title.isEmpty()) return null
            return mapOf(
                "title" to title,
                "artist" to artist,
            )
        }
    }

    private class SignatureGenerator {
        private val pending = mutableListOf<Int>()
        private val fft = Radix2Fft(2048)
        private val window = DoubleArray(2048) { i ->
            0.5 - 0.5 * cos(2.0 * PI * (i + 1) / 2049.0)
        }
        private val realBuf = DoubleArray(2048)
        private val imagBuf = DoubleArray(2048)
        private val ring = IntArray(2048)
        private var ringPos = 0
        private val fftRing = Array(256) { DoubleArray(1025) }
        private var fftPos = 0
        private var fftCount = 0
        private val spreadRing = Array(256) { DoubleArray(1025) }
        private var spreadPos = 0
        private var spreadCount = 0
        private var sigSamples = 0
        private val bands = arrayOf(
            intArrayOf(0, 250, 520),
            intArrayOf(1, 520, 1450),
            intArrayOf(2, 1450, 3500),
            intArrayOf(3, 3500, 5500),
        )
        private val bandPeaks = linkedMapOf<Int, MutableList<Triple<Int, Int, Int>>>()

        fun feed(samples: ShortArray) {
            for (s in samples) pending.add(s.toInt())
            var idx = 0
            while (idx + 128 <= pending.size) {
                for (k in 0 until 128) {
                    ring[ringPos] = pending[idx + k]
                    ringPos = (ringPos + 1) and 2047
                }
                sigSamples += 128
                stepFft()
                idx += 128
            }
        }

        private fun stepFft() {
            for (i in 0 until 2048) {
                val sample = ring[(ringPos + i) and 2047]
                realBuf[i] = sample * window[i]
                imagBuf[i] = 0.0
            }
            fft.fft(realBuf, imagBuf)
            val mag = fftRing[fftPos]
            for (i in 0 until 1025) {
                val v = (realBuf[i] * realBuf[i] + imagBuf[i] * imagBuf[i]) / (1 shl 17)
                mag[i] = max(v, 1e-10)
            }
            fftPos = (fftPos + 1) and 255
            fftCount++

            // Spread max filter
            val spread = spreadRing[spreadPos]
            System.arraycopy(mag, 0, spread, 0, 1025)
            for (j in 0 until 1025) {
                var m = spread[j]
                for (d in -2..2) {
                    val p = j + d
                    if (p in 0 until 1025 && spread[p] > m) m = spread[p]
                }
                spread[j] = m
            }
            spreadPos = (spreadPos + 1) and 255
            spreadCount++

            if (spreadCount >= 49) {
                val centerFft = fftRing[(fftPos - 49 + 256) and 255]
                val prevSpread = spreadRing[(spreadPos - 49 + 256) and 255]
                val passNumber = fftCount - 49
                for (bin in 10 until 1015) {
                    val valBin = centerFft[bin]
                    if (valBin > prevSpread[bin] && valBin > 1.0 / 64.0) {
                        var isMax = true
                        for (nb in -1..1) {
                            if (centerFft[bin + nb] > valBin) {
                                isMax = false
                                break
                            }
                        }
                        if (isMax) {
                            val freqHz = bin * 16000.0 / 2048.0
                            val bandId = bands.firstOrNull { freqHz >= it[1] && freqHz < it[2] }?.get(0) ?: continue
                            val magInt = ((ln(max(1.0, valBin * 64.0)) * 1477.3) + 6144.0).toInt().coerceIn(0, 65535)
                            val list = bandPeaks.getOrPut(bandId) { mutableListOf() }
                            if (list.size < 255) {
                                list.add(Triple(passNumber, magInt, bin))
                            }
                        }
                    }
                }
            }
        }

        fun buildUri(): String {
            val contents = ByteArrayOutputStream()
            for ((bandId, peaks) in bandPeaks) {
                val buf = ByteArrayOutputStream()
                var lastPass = 0
                for ((pass, mag, bin) in peaks) {
                    val diff = pass - lastPass
                    if (diff >= 255) {
                        buf.write(0xff)
                        writeIntLE(buf, pass)
                    } else {
                        buf.write(diff and 0xff)
                    }
                    writeShortLE(buf, mag)
                    writeShortLE(buf, bin)
                    lastPass = pass
                }
                val bytes = buf.toByteArray()
                val header = ByteBuffer.allocate(8).order(ByteOrder.LITTLE_ENDIAN)
                header.putInt(0x60030040 + bandId)
                header.putInt(bytes.size)
                contents.write(header.array())
                contents.write(bytes)
                val pad = (4 - (bytes.size % 4)) % 4
                repeat(pad) { contents.write(0) }
            }

            val bodyBytes = contents.toByteArray()
            val totalSize = 48 + bodyBytes.size
            val out = ByteBuffer.allocate(totalSize).order(ByteOrder.LITTLE_ENDIAN)
            out.putInt(0xcafe2580.toInt())
            out.putInt(0) // crc32 placeholder
            out.putInt(bodyBytes.size + 40)
            out.putInt(0x94119c00.toInt())
            out.putInt(0)
            out.putInt(0)
            out.putInt(0)
            out.putInt(0x18000000) // sample rate 16kHz tag
            out.putInt(0)
            out.putInt(sigSamples + (SAMPLE_RATE_HZ * 0.24).toInt())
            out.putInt((15 shl 19) + 0x40000)
            out.putInt(0x40000000)
            out.put(bodyBytes)

            val raw = out.array()
            val crc = CRC32()
            crc.update(raw, 8, raw.size - 8)
            ByteBuffer.wrap(raw, 4, 4).order(ByteOrder.LITTLE_ENDIAN).putInt(crc.value.toInt())
            return "data:audio/vnd.shazam.sig;base64," + Base64.encodeToString(raw, Base64.NO_WRAP)
        }

        private fun writeIntLE(out: ByteArrayOutputStream, v: Int) {
            out.write(v and 0xff)
            out.write((v ushr 8) and 0xff)
            out.write((v ushr 16) and 0xff)
            out.write((v ushr 24) and 0xff)
        }

        private fun writeShortLE(out: ByteArrayOutputStream, v: Int) {
            out.write(v and 0xff)
            out.write((v ushr 8) and 0xff)
        }
    }

    private class Radix2Fft(private val n: Int) {
        fun fft(real: DoubleArray, imag: DoubleArray) {
            var j = 0
            for (i in 1 until n) {
                var bit = n shr 1
                while (j and bit != 0) {
                    j = j xor bit
                    bit = bit shr 1
                }
                j = j xor bit
                if (i < j) {
                    val tr = real[i]; real[i] = real[j]; real[j] = tr
                    val ti = imag[i]; imag[i] = imag[j]; imag[j] = ti
                }
            }
            var len = 2
            while (len <= n) {
                val ang = -2.0 * PI / len
                val wlenR = cos(ang)
                val wlenI = sin(ang)
                var i = 0
                while (i < n) {
                    var wr = 1.0
                    var wi = 0.0
                    for (k in 0 until len / 2) {
                        val uR = real[i + k]
                        val uI = imag[i + k]
                        val vR = real[i + k + len / 2] * wr - imag[i + k + len / 2] * wi
                        val vI = real[i + k + len / 2] * wi + imag[i + k + len / 2] * wr
                        real[i + k] = uR + vR
                        imag[i + k] = uI + vI
                        real[i + k + len / 2] = uR - vR
                        imag[i + k + len / 2] = uI - vI
                        val nextWr = wr * wlenR - wi * wlenI
                        wi = wr * wlenI + wi * wlenR
                        wr = nextWr
                    }
                    i += len
                }
                len = len shl 1
            }
        }
    }
}
