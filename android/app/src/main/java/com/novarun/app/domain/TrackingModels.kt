package com.novarun.app.domain

enum class ActivityMode(val key: String) {
    WALK("walk"),
    RUN("run");

    companion object {
        fun fromKey(key: String): ActivityMode =
            entries.firstOrNull { it.key == key } ?: RUN
    }
}

enum class GpsSignalStatus {
    IDLE,
    SEARCHING,
    GOOD,
    FAIR,
    WEAK,
    LOST,
    DENIED,
    UNAVAILABLE
}

enum class StepSensorStatus {
    IDLE,
    ACTIVE_COUNTER,
    ACTIVE_DETECTOR,
    PERMISSION_REQUIRED,
    DENIED,
    UNAVAILABLE
}

enum class SessionPhase {
    IDLE,
    RUNNING,
    PAUSED
}

data class GpsPoint(
    val lat: Double,
    val lng: Double,
    val accuracy: Float,
    val timestamp: Long,
    val speedMs: Float? = null,
    val altitude: Double? = null
)

data class KmSplit(
    val km: Int,
    val durationSec: Long,
    val paceSecPerKm: Long,
    val avgSpeedKmh: Double,
    val completedAt: Long
)

data class TrackingSnapshot(
    val sessionId: String? = null,
    val mode: ActivityMode = ActivityMode.RUN,
    val phase: SessionPhase = SessionPhase.IDLE,
    val startedAt: Long = 0L,
    val elapsedSec: Long = 0L,
    val distanceKm: Double = 0.0,
    val currentSpeedKmh: Double = 0.0,
    val maxSpeedKmh: Double = 0.0,
    val steps: Int = 0,
    val calories: Int = 0,
    val route: List<GpsPoint> = emptyList(),
    val splits: List<KmSplit> = emptyList(),
    val gpsStatus: GpsSignalStatus = GpsSignalStatus.IDLE,
    val gpsAccuracyM: Float? = null,
    val gpsRejectedPoints: Int = 0,
    val isApproximateLocation: Boolean = false,
    val stepStatus: StepSensorStatus = StepSensorStatus.IDLE,
    val isSaving: Boolean = false,
    val lastError: String? = null
) {
    val avgSpeedKmh: Double
        get() = if (elapsedSec > 0 && distanceKm.isFinite() && distanceKm >= 0.0) {
            distanceKm / (elapsedSec / 3600.0)
        } else 0.0

    val avgPaceSecPerKm: Long?
        get() = if (distanceKm.isFinite() && distanceKm >= 0.05 && elapsedSec > 0L) {
            (elapsedSec / distanceKm).toLong()
        } else null

    val bestPaceSecPerKm: Long?
        get() = splits.filter { it.paceSecPerKm > 0L }.minOfOrNull { it.paceSecPerKm }
}

data class UserSettings(
    val language: String = "ar", // "ar" | "en"
    val darkTheme: Boolean = true,
    val voiceCoachEnabled: Boolean = true,
    val gpsMaxAccuracyM: Float = 35f,
    val dailyStepGoal: Int = 8000,
    val dailyDistanceGoalKm: Float = 5f,
    val profileName: String = "",
    val age: Int? = null,
    val heightCm: Int? = null,
    val weightKg: Int? = null,
    val audioVolume: Float = 0.9f
)
