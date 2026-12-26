package com.novarun.app

import com.novarun.app.data.db.NovaConverters
import com.novarun.app.domain.ActivityMode
import com.novarun.app.domain.GpsPoint
import com.novarun.app.domain.KmSplit
import com.novarun.app.domain.MetricsUtils
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class MetricsUtilsTest {

    @Test
    fun haversineMeters_samePointReturnsZero() {
        val p = GpsPoint(lat = 30.0444, lng = 31.2357, accuracy = 5f, timestamp = 1000L)
        assertEquals(0.0, MetricsUtils.haversineMeters(p, p), 0.001)
    }

    @Test
    fun haversineMeters_knownNorthSouthDistance() {
        val a = GpsPoint(lat = 0.0, lng = 0.0, accuracy = 5f, timestamp = 1000L)
        val b = GpsPoint(lat = 0.01, lng = 0.0, accuracy = 5f, timestamp = 10000L)
        val meters = MetricsUtils.haversineMeters(a, b)
        assertEquals(1111.95, meters, 5.0)
    }

    @Test
    fun haversineMeters_handlesNonFiniteInputsSafely() {
        val bad = GpsPoint(lat = Double.NaN, lng = 0.0, accuracy = 5f, timestamp = 1000L)
        val ok = GpsPoint(lat = 0.0, lng = 0.0, accuracy = 5f, timestamp = 2000L)
        assertEquals(0.0, MetricsUtils.haversineMeters(bad, ok), 0.0)
    }

    @Test
    fun evaluateGpsSegment_rejectsInvalidCoordsAndBadAccuracy() {
        val invalidLat = GpsPoint(lat = 95.0, lng = 0.0, accuracy = 5f, timestamp = 1000L)
        val resInvalid = MetricsUtils.evaluateGpsSegment(null, invalidLat, ActivityMode.RUN, 45f)
        assertFalse(resInvalid.accepted)
        assertEquals("invalid_coords", resInvalid.reason)

        val zeroAcc = GpsPoint(lat = 10.0, lng = 10.0, accuracy = 0f, timestamp = 1000L)
        assertFalse(MetricsUtils.evaluateGpsSegment(null, zeroAcc, ActivityMode.RUN, 45f).accepted)

        val noisy = GpsPoint(lat = 10.0, lng = 10.0, accuracy = 120f, timestamp = 1000L)
        val resNoisy = MetricsUtils.evaluateGpsSegment(null, noisy, ActivityMode.WALK, 45f)
        assertFalse(resNoisy.accepted)
        assertEquals("low_accuracy", resNoisy.reason)
    }

    @Test
    fun evaluateGpsSegment_rejectsJitterAndSpikesAndAcceptsValidRun() {
        val start = GpsPoint(lat = 10.0, lng = 10.0, accuracy = 6f, timestamp = 1000L)
        val jitter = GpsPoint(lat = 10.000005, lng = 10.0, accuracy = 6f, timestamp = 3000L)
        val resJitter = MetricsUtils.evaluateGpsSegment(start, jitter, ActivityMode.RUN, 45f)
        assertFalse(resJitter.accepted)
        assertEquals("jitter", resJitter.reason)

        val spike = GpsPoint(lat = 10.01, lng = 10.0, accuracy = 6f, timestamp = 2000L)
        val resSpike = MetricsUtils.evaluateGpsSegment(start, spike, ActivityMode.WALK, 45f)
        assertFalse(resSpike.accepted)
        assertEquals("spike", resSpike.reason)

        val validRun = GpsPoint(lat = 10.0001, lng = 10.0, accuracy = 6f, timestamp = 4000L)
        val resValid = MetricsUtils.evaluateGpsSegment(start, validRun, ActivityMode.RUN, 45f)
        assertTrue(resValid.accepted)
        assertTrue(resValid.deltaMeters > 10.0)
    }

    @Test
    fun computeCrossedSplits_handlesMultiKmJumpAccurately() {
        val splits = MetricsUtils.computeCrossedSplits(
            lastSplitKm = 0,
            lastSplitElapsedSec = 0L,
            newDistanceKm = 3.15,
            currentElapsedSec = 905L,
            completedAtMs = 99999L
        )
        assertEquals(3, splits.size)
        assertEquals(listOf(1, 2, 3), splits.map { it.km })
        assertEquals(905L, splits.sumOf { it.durationSec })
        assertEquals(listOf(302L, 302L, 301L), splits.map { it.durationSec })
    }

    @Test
    fun computeCrossedSplits_returnsEmptyWhenNoNewKmCrossed() {
        val splits = MetricsUtils.computeCrossedSplits(
            lastSplitKm = 2,
            lastSplitElapsedSec = 600L,
            newDistanceKm = 2.99,
            currentElapsedSec = 890L,
            completedAtMs = 50000L
        )
        assertTrue(splits.isEmpty())
    }

    @Test
    fun estimateCalories_guardsInvalidAndExtremeValues() {
        assertEquals(0, MetricsUtils.estimateCalories(ActivityMode.WALK, 0L, 0.0, 70))
        assertEquals(0, MetricsUtils.estimateCalories(ActivityMode.RUN, -50L, Double.NaN, 70))

        val normal = MetricsUtils.estimateCalories(ActivityMode.RUN, 1800L, 5.0, 70)
        assertTrue("Expected realistic run calories, got $normal", normal in 250..500)

        val defaultWeight = MetricsUtils.estimateCalories(ActivityMode.RUN, 1800L, 5.0, null)
        val outOfRangeWeight = MetricsUtils.estimateCalories(ActivityMode.RUN, 1800L, 5.0, 999)
        assertEquals(defaultWeight, outOfRangeWeight)

        val capped = MetricsUtils.estimateCalories(ActivityMode.RUN, 1_000_000L, 99999.0, 250)
        assertTrue(capped <= 25000)
    }

    @Test
    fun formattingHelpers_handleNormalAndInvalidInputs() {
        assertEquals("05:09", MetricsUtils.formatDuration(309L))
        assertEquals("1:01:05", MetricsUtils.formatDuration(3665L))
        assertEquals("00:00", MetricsUtils.formatDuration(-10L))

        assertEquals("5:30", MetricsUtils.formatPace(330L))
        assertEquals("--:--", MetricsUtils.formatPace(null))
        assertEquals("--:--", MetricsUtils.formatPace(0L))
        assertEquals("--:--", MetricsUtils.formatPace(4000L))

        assertEquals("0.00", MetricsUtils.formatKm(Double.NaN))
        assertEquals("0.00", MetricsUtils.formatKm(-2.5))
        assertEquals("0.0", MetricsUtils.formatSpeed(Double.POSITIVE_INFINITY))
    }

    @Test
    fun converters_roundTripAndHandleBlankStrings() {
        val conv = NovaConverters()

        assertTrue(conv.toGpsPoints("").isEmpty())
        assertTrue(conv.toKmSplits("   ").isEmpty())
        assertTrue(conv.toStringList("not-json").isEmpty())

        val pts = listOf(GpsPoint(12.3, 45.6, 4.5f, 123456L))
        assertEquals(pts, conv.toGpsPoints(conv.fromGpsPoints(pts)))

        val splits = listOf(KmSplit(1, 310L, 310L, 11.61, 999L))
        assertEquals(splits, conv.toKmSplits(conv.fromKmSplits(splits)))

        val uris = listOf("content://media/a", "content://media/b")
        assertEquals(uris, conv.toStringList(conv.fromStringList(uris)))
    }
}
