package com.novarun.app.data.db

import androidx.room.Entity
import androidx.room.PrimaryKey
import com.novarun.app.domain.GpsPoint
import com.novarun.app.domain.KmSplit

@Entity(tableName = "activities")
data class ActivityEntity(
    @PrimaryKey val id: String,
    val mode: String, // "walk" | "run"
    val title: String,
    val startedAt: Long,
    val endedAt: Long,
    val durationSec: Long,
    val distanceKm: Double,
    val avgSpeedKmh: Double,
    val maxSpeedKmh: Double,
    val avgPaceSecPerKm: Long?,
    val bestPaceSecPerKm: Long?,
    val steps: Int,
    val calories: Int,
    val route: List<GpsPoint>,
    val splits: List<KmSplit>,
    val stepSource: String,
    val gpsRejectedPoints: Int,
    val avgGpsAccuracyM: Int?
)

@Entity(tableName = "active_session_draft")
data class ActiveSessionDraftEntity(
    @PrimaryKey val key: String = "current",
    val sessionId: String,
    val mode: String,
    val startedAt: Long,
    val lastUpdatedAt: Long,
    val elapsedSec: Long,
    val distanceKm: Double,
    val maxSpeedKmh: Double,
    val steps: Int,
    val route: List<GpsPoint>,
    val splits: List<KmSplit>,
    val lastSplitKm: Int,
    val lastSplitElapsedSec: Long,
    val gpsRejectedPoints: Int,
    val accuracySum: Double = 0.0,
    val accuracyCount: Int = 0,
    val isApproximateLocation: Boolean = false
)

@Entity(tableName = "challenges")
data class ChallengeEntity(
    @PrimaryKey val id: String,
    val titleAr: String,
    val titleEn: String,
    val targetKm: Double,
    val mode: String, // "all" | "walk" | "run"
    val isDefault: Boolean,
    val createdAt: Long
)

@Entity(tableName = "local_tracks")
data class LocalTrackEntity(
    @PrimaryKey val id: String,
    val uriString: String,
    val title: String,
    val artist: String,
    val album: String,
    val durationMs: Long,
    val addedAt: Long
)

@Entity(tableName = "playlists")
data class PlaylistEntity(
    @PrimaryKey val id: String,
    val name: String,
    val trackIds: List<String>,
    val createdAt: Long
)
