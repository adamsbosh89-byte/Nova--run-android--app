package com.novarun.app.data.repo

import com.novarun.app.data.db.*
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

class WorkoutRepository(private val dao: NovaDao) {
    private val seedMutex = Mutex()

    val activities: Flow<List<ActivityEntity>> = dao.observeActivities()
    val challenges: Flow<List<ChallengeEntity>> = dao.observeChallenges()
    val tracks: Flow<List<LocalTrackEntity>> = dao.observeTracks()
    val playlists: Flow<List<PlaylistEntity>> = dao.observePlaylists()

    suspend fun ensureDefaultChallenges() = seedMutex.withLock {
        dao.insertChallengesIgnore(
            listOf(
                ChallengeEntity("default-5km", "تحدي 5 كيلومتر", "5 KM Challenge", 5.0, "all", true, 1L),
                ChallengeEntity("default-10km", "تحدي 10 كيلومتر", "10 KM Challenge", 10.0, "all", true, 2L),
                ChallengeEntity("default-21km", "تحدي نصف الماراثون 21 KM", "21 KM Half Marathon", 21.0, "all", true, 3L),
                ChallengeEntity("default-42km", "تحدي الماراثون 42 KM", "42 KM Marathon", 42.0, "all", true, 4L)
            )
        )
    }

    suspend fun saveActivity(entity: ActivityEntity) = dao.insertActivity(entity)
    suspend fun deleteActivity(id: String) = dao.deleteActivity(id)

    suspend fun getDraftSession() = dao.getDraftSession()
    suspend fun saveDraftSession(draft: ActiveSessionDraftEntity) = dao.saveDraftSession(draft)
    suspend fun clearDraftSession() = dao.clearDraftSession()

    suspend fun saveChallenge(challenge: ChallengeEntity) = dao.insertChallenge(challenge)
    suspend fun deleteChallenge(id: String) = dao.deleteChallenge(id)

    suspend fun saveTrack(track: LocalTrackEntity) = dao.insertTrack(track)
    suspend fun deleteTrack(id: String) = dao.deleteTrack(id)

    suspend fun savePlaylist(playlist: PlaylistEntity) = dao.insertPlaylist(playlist)
    suspend fun deletePlaylist(id: String) = dao.deletePlaylist(id)
}
