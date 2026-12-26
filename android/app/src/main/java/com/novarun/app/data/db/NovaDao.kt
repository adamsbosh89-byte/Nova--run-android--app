package com.novarun.app.data.db

import androidx.room.*
import kotlinx.coroutines.flow.Flow

@Dao
interface NovaDao {
    // Activities
    @Query("SELECT * FROM activities ORDER BY startedAt DESC")
    fun observeActivities(): Flow<List<ActivityEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertActivity(entity: ActivityEntity)

    @Query("DELETE FROM activities WHERE id = :id")
    suspend fun deleteActivity(id: String)

    // Crash recovery draft session
    @Query("SELECT * FROM active_session_draft WHERE `key` = 'current' LIMIT 1")
    suspend fun getDraftSession(): ActiveSessionDraftEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun saveDraftSession(draft: ActiveSessionDraftEntity)

    @Query("DELETE FROM active_session_draft")
    suspend fun clearDraftSession()

    // Challenges
    @Query("SELECT * FROM challenges ORDER BY createdAt ASC")
    fun observeChallenges(): Flow<List<ChallengeEntity>>

    @Query("SELECT COUNT(*) FROM challenges")
    suspend fun countChallenges(): Int

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertChallenge(challenge: ChallengeEntity)

    @Insert(onConflict = OnConflictStrategy.IGNORE)
    suspend fun insertChallengesIgnore(challenges: List<ChallengeEntity>)

    @Query("DELETE FROM challenges WHERE id = :id")
    suspend fun deleteChallenge(id: String)

    // Local audio tracks (SAF / MediaStore URIs)
    @Query("SELECT * FROM local_tracks ORDER BY addedAt DESC")
    fun observeTracks(): Flow<List<LocalTrackEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertTrack(track: LocalTrackEntity)

    @Query("DELETE FROM local_tracks WHERE id = :id")
    suspend fun deleteTrack(id: String)

    // Playlists
    @Query("SELECT * FROM playlists ORDER BY createdAt DESC")
    fun observePlaylists(): Flow<List<PlaylistEntity>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertPlaylist(playlist: PlaylistEntity)

    @Query("DELETE FROM playlists WHERE id = :id")
    suspend fun deletePlaylist(id: String)
}
