package expo.modules.viyapotoken

import android.animation.ValueAnimator
import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.Path
import android.graphics.PathMeasure
import android.graphics.Shader
import android.view.animation.AccelerateDecelerateInterpolator
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.views.ExpoView

/**
 * Native Android Canvas view that draws "Viya" in a smooth Apple "hello"-style
 * cursive stroke using PathMeasure + ValueAnimator.
 */
class ViyaCursiveView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
    private var strokeColorHex: Int = Color.WHITE
    private var accentColorHex: Int = Color.parseColor("#19E07A")
    private var progress: Float = 0f

    private val fullPath = Path()
    private val partialPath = Path()
    private val pathMeasure = PathMeasure()
    private var totalLength = 0f
    private var lastW = 0f
    private var lastH = 0f

    private val strokePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeCap = Paint.Cap.ROUND
        strokeJoin = Paint.Join.ROUND
    }

    private val dotPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.FILL
    }

    private var animator: ValueAnimator? = null

    init {
        setWillNotDraw(false)
        startAnimation()
    }

    fun setStrokeColorHex(hex: String) {
        try {
            strokeColorHex = Color.parseColor(hex)
            invalidate()
        } catch (_: Throwable) {}
    }

    fun setAccentColorHex(hex: String) {
        try {
            accentColorHex = Color.parseColor(hex)
            invalidate()
        } catch (_: Throwable) {}
    }

    private fun startAnimation() {
        animator?.cancel()
        animator = ValueAnimator.ofFloat(0f, 1f).apply {
            duration = 1550L
            interpolator = AccelerateDecelerateInterpolator()
            addUpdateListener { anim ->
                progress = anim.animatedValue as Float
                invalidate()
            }
            start()
        }
    }

    override fun onDetachedFromWindow() {
        animator?.cancel()
        super.onDetachedFromWindow()
    }

    private fun rebuildPathIfNeeded(w: Float, h: Float) {
        if (w <= 0f || h <= 0f || (w == lastW && h == lastH)) return
        lastW = w
        lastH = h

        val sx = w / 360f
        val sy = h / 150f
        fun px(x: Float) = x * sx
        fun py(y: Float) = y * sy

        fullPath.reset()
        fullPath.moveTo(px(28f), py(42f))
        fullPath.cubicTo(px(36f), py(42f), px(46f), py(88f), px(56f), py(112f))
        fullPath.cubicTo(px(62f), py(124f), px(68f), py(124f), px(78f), py(104f))
        fullPath.cubicTo(px(92f), py(74f), px(110f), py(38f), px(124f), py(34f))
        fullPath.cubicTo(px(118f), py(62f), px(116f), py(92f), px(126f), py(106f))
        fullPath.cubicTo(px(134f), py(116f), px(146f), py(112f), px(156f), py(96f))
        fullPath.cubicTo(px(164f), py(82f), px(168f), py(68f), px(172f), py(66f))
        fullPath.cubicTo(px(166f), py(86f), px(168f), py(108f), px(178f), py(110f))
        fullPath.cubicTo(px(188f), py(112f), px(198f), py(96f), px(206f), py(76f))
        fullPath.cubicTo(px(210f), py(66f), px(212f), py(66f), px(210f), py(78f))
        fullPath.cubicTo(px(208f), py(98f), px(214f), py(110f), px(224f), py(108f))
        fullPath.cubicTo(px(234f), py(106f), px(244f), py(86f), px(250f), py(68f))
        fullPath.cubicTo(px(246f), py(96f), px(246f), py(126f), px(232f), py(138f))
        fullPath.cubicTo(px(218f), py(148f), px(204f), py(138f), px(212f), py(122f))
        fullPath.cubicTo(px(222f), py(106f), px(254f), py(96f), px(272f), py(86f))
        fullPath.cubicTo(px(286f), py(78f), px(294f), py(64f), px(282f), py(64f))
        fullPath.cubicTo(px(268f), py(64f), px(260f), py(88f), px(268f), py(104f))
        fullPath.cubicTo(px(276f), py(116f), px(292f), py(108f), px(300f), py(84f))
        fullPath.cubicTo(px(304f), py(72f), px(306f), py(74f), px(304f), py(90f))
        fullPath.cubicTo(px(302f), py(106f), px(314f), py(114f), px(334f), py(98f))

        pathMeasure.setPath(fullPath, false)
        totalLength = pathMeasure.length
        strokePaint.strokeWidth = 7.5f * minOf(sx, sy)
        strokePaint.shader = LinearGradient(
            0f, 0f, w, 0f,
            intArrayOf(strokeColorHex, strokeColorHex, accentColorHex),
            floatArrayOf(0f, 0.72f, 1f),
            Shader.TileMode.CLAMP
        )
    }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        val w = width.toFloat()
        val h = height.toFloat()
        rebuildPathIfNeeded(w, h)
        if (totalLength <= 0f) return

        partialPath.reset()
        pathMeasure.getSegment(0f, totalLength * progress.coerceIn(0f, 1f), partialPath, true)
        canvas.drawPath(partialPath, strokePaint)

        if (progress >= 0.45f) {
            val dotAlpha = (((progress - 0.45f) / 0.18f).coerceIn(0f, 1f) * 255f).toInt()
            dotPaint.color = accentColorHex
            dotPaint.alpha = dotAlpha
            val sx = w / 360f
            val sy = h / 150f
            canvas.drawCircle(175f * sx, 44f * sy, 5.2f * minOf(sx, sy), dotPaint)
        }
    }
}
