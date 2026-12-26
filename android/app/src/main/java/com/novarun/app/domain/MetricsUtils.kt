package com.novarun.app.domain

import java.util.Locale
import kotlin.math.*

object MetricsUtils {
    private const val EARTH_RADIUS_M = 6371000.0

    fun haversineMeters(a: GpsPoint, b: GpsPoint): Double {
        if (!a.lat.isFinite() || !a.lng.isFinite() || !b.lat.isFinite() || !b.lng.isFinite()) {
            return 0.0
        }
        val dLat = Math.toRadians(b.lat - a.lat)
        val dLng = Math.toRadians(b.lng - a.lng)
        val lat1 = Math.toRadians(a.lat)
        val lat2 = Math.toRadians(b.lat)
        val sinLat = sin(dLat / 2.0)
        val sinLng = sin(dLng / 2.0)
        val h = (sinLat * sinLat + cos(lat1) * cos(lat2) * sinLng * sinLng).coerceIn(0.0, 1.0)
        return 2.0 * EARTH_RADIUS_M * asin(sqrt(h))
    }

    data class SegmentCheck(
        val accepted: Boolean,
        val deltaMeters: Double,
        val speedMs: Double,
        val reason: String? = null
    )

    fun evaluateGpsSegment(
        prev: GpsPoint?,
        next: GpsPoint,
        mode: ActivityMode,
        maxAccuracyM: Float
    ): SegmentCheck {
        if (!next.lat.isFinite() || !next.lng.isFinite() ||
            next.lat !in -90.0..90.0 || next.lng !in -180.0..180.0
        ) {
            return SegmentCheck(false, 0.0, 0.0, "invalid_coords")
        }
        if (!next.accuracy.isFinite() || next.accuracy <= 0f || next.accuracy > maxAccuracyM) {
            return SegmentCheck(false, 0.0, 0.0, "low_accuracy")
        }
        if (prev == null) {
            return SegmentCheck(true, 0.0, 0.0)
        }
        val dtSec = (next.timestamp - prev.timestamp) / 1000.0
        if (!dtSec.isFinite() || dtSec <= 0.3) {
            return SegmentCheck(false, 0.0, 0.0, "too_frequent")
        }
        val delta = haversineMeters(prev, next)
        val minMove = max(2.5, min(8.0, next.accuracy * 0.25))
        if (delta < minMove) {
            return SegmentCheck(false, 0.0, 0.0, "jitter")
        }
        val speedMs = delta / dtSec
        val maxHumanSpeedMs = if (mode == ActivityMode.WALK) 4.8 else 12.5
        if (!speedMs.isFinite() || speedMs > maxHumanSpeedMs) {
            return SegmentCheck(false, 0.0, speedMs, "spike")
        }
        return SegmentCheck(true, delta, speedMs)
    }

    /**
     * Generates one KmSplit entry for every whole kilometer crossed between
     * [lastSplitKm] and floor([newDistanceKm]). Handles multi-KM jumps accurately
     * by distributing the elapsed duration evenly across crossed splits.
     */
    fun computeCrossedSplits(
        lastSplitKm: Int,
        lastSplitElapsedSec: Long,
        newDistanceKm: Double,
        currentElapsedSec: Long,
        completedAtMs: Long
    ): List<KmSplit> {
        if (!newDistanceKm.isFinite() || newDistanceKm <= 0.0) return emptyList()
        val completedWholeKm = floor(newDistanceKm).toInt()
        if (completedWholeKm <= lastSplitKm) return emptyList()

        val count = completedWholeKm - lastSplitKm
        val totalSplitDur = max(count.toLong(), currentElapsedSec - lastSplitElapsedSec)
        val basePerKm = totalSplitDur / count
        val remainder = totalSplitDur % count

        return (1..count).map { step ->
            val kmNumber = lastSplitKm + step
            val dur = (basePerKm + if (step <= remainder) 1L else 0L).coerceAtLeast(1L)
            val speedKmh = 3600.0 / dur
            KmSplit(
                km = kmNumber,
                durationSec = dur,
                paceSecPerKm = dur,
                avgSpeedKmh = speedKmh,
                completedAt = completedAtMs
            )
        }
    }

    /**
     * Estimates calories using METs and optional user weight.
     * Safely guards against invalid/NaN/negative inputs and caps implausible outliers.
     */
    fun estimateCalories(
        mode: ActivityMode,
        durationSec: Long,
        distanceKm: Double,
        weightKg: Int?
    ): Int {
        if (durationSec <= 0L && (!distanceKm.isFinite() || distanceKm <= 0.0)) return 0
        val safeDurationSec = durationSec.coerceIn(0L, 48L * 3600L)
        val safeDistanceKm = if (distanceKm.isFinite()) distanceKm.coerceIn(0.0, 500.0) else 0.0
        if (safeDurationSec == 0L && safeDistanceKm == 0.0) return 0

        val weight = if (weightKg != null && weightKg in 25..250) weightKg.toDouble() else 70.0
        val hours = safeDurationSec / 3600.0
        val avgKmh = if (hours > 0.0) (safeDistanceKm / hours).coerceIn(0.0, 45.0) else 0.0

        val met = when (mode) {
            ActivityMode.WALK -> when {
                avgKmh > 6.0 -> 5.0
                avgKmh > 4.5 -> 3.8
                else -> 3.5
            }
            ActivityMode.RUN -> when {
                avgKmh > 12.0 -> 12.3
                avgKmh > 9.5 -> 9.8
                avgKmh > 7.5 -> 8.3
                else -> 7.0
            }
        }
        val byTime = met * weight * hours
        val byDist = safeDistanceKm * weight * if (mode == ActivityMode.RUN) 1.036 else 0.72
        val blended = when {
            hours <= 0.0 -> byDist
            safeDistanceKm > 0.05 -> byTime * 0.4 + byDist * 0.6
            else -> byTime
        }
        if (!blended.isFinite() || blended < 0.0) return 0
        return blended.roundToInt().coerceIn(0, 25000)
    }

    fun formatDuration(totalSec: Long): String {
        val s = max(0L, totalSec)
        val h = s / 3600
        val m = (s % 3600) / 60
        val sec = s % 60
        return if (h > 0) {
            String.format(Locale.US, "%d:%02d:%02d", h, m, sec)
        } else {
            String.format(Locale.US, "%02d:%02d", m, sec)
        }
    }

    fun formatPace(paceSecPerKm: Long?): String {
        if (paceSecPerKm == null || paceSecPerKm <= 0L || paceSecPerKm > 3599L) return "--:--"
        return String.format(Locale.US, "%d:%02d", paceSecPerKm / 60, paceSecPerKm % 60)
    }

    fun formatKm(km: Double): String {
        val safe = if (km.isFinite()) max(0.0, km) else 0.0
        return String.format(Locale.US, "%.2f", safe)
    }

    fun formatSpeed(kmh: Double): String {
        val safe = if (kmh.isFinite()) max(0.0, kmh) else 0.0
        return String.format(Locale.US, "%.1f", safe)
    }
}
