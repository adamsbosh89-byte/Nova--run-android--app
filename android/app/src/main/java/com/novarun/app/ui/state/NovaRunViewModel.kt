package com.novarun.app.ui.state

import android.app.Application
import android.content.ComponentName
import android.media.MediaMetadataRetriever
import android.net.Uri
import androidx.core.content.ContextCompat
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.common.Player
import androidx.media3.session.MediaController
import androidx.media3.session.SessionToken
import com.google.common.util.concurrent.ListenableFuture
import com.novarun.app.NovaRunApplication
import com.novarun.app.data.db.*
import com.novarun.app.domain.ActivityMode
import com.novarun.app.domain.TrackingSnapshot
import com.novarun.app.domain.UserSettings
import com.novarun.app.service.NovaMusicService
import com.novarun.app.service.TrackingService
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.*
import kotlinx.coroutines.launch
import java.util.UUID

data class AudioUiState(
    val currentTrackId: String? = null,
    val isPlaying: Boolean = false,
    val positionMs: Long = 0L,
    val durationMs: Long = 0L,
    val shuffle: Boolean = false,
    val repeatMode: Int = Player.REPEAT_MODE_OFF
)

class NovaRunViewModel(application: Application) : AndroidViewModel(application) {
    private val app = application as NovaRunApplication
    private val workoutRepo = app.workoutRepository
    private val settingsRepo = app.settingsRepository

    val settings: StateFlow<UserSettings> = settingsRepo.settingsFlow
        .stateIn(viewModelScope, SharingStarted.Eagerly, UserSettings())

    val activities: StateFlow<List<ActivityEntity>> = workoutRepo.activities
        .stateIn(viewModelScope, SharingStarted.Eagerly, emptyList())

    val challenges: StateFlow<List<ChallengeEntity>> = workoutRepo.challenges
        .stateIn(viewModelScope, SharingStarted.Eagerly, emptyList())

    val tracks: StateFlow<List<LocalTrackEntity>> = workoutRepo.tracks
        .stateIn(viewModelScope, SharingStarted.Eagerly, emptyList())

    val playlists: StateFlow<List<PlaylistEntity>> = workoutRepo.playlists
        .stateIn(viewModelScope, SharingStarted.Eagerly, emptyList())

    val trackingState: StateFlow<TrackingSnapshot> = TrackingService.state

    private val _draftSession = MutableStateFlow<ActiveSessionDraftEntity?>(null)
    val draftSession: StateFlow<ActiveSessionDraftEntity?> = _draftSession.asStateFlow()

    private val _audioState = MutableStateFlow(AudioUiState())
    val audioState: StateFlow<AudioUiState> = _audioState.asStateFlow()

    private var controllerFuture: ListenableFuture<MediaController>? = null
    private var mediaController: MediaController? = null

    init {
        viewModelScope.launch(Dispatchers.IO) {
            val draft = workoutRepo.getDraftSession()
            if (draft != null && (draft.elapsedSec > 5 || draft.distanceKm > 0.01 || draft.steps > 5)) {
                _draftSession.value = draft
            }
        }
        connectMediaController()
        startAudioPositionPoller()
    }

    private fun connectMediaController() {
        val token = SessionToken(app, ComponentName(app, NovaMusicService::class.java))
        controllerFuture = MediaController.Builder(app, token).buildAsync()
        controllerFuture?.addListener(
            {
                runCatching {
                    val mc = controllerFuture?.get() ?: return@runCatching
                    mediaController = mc
                    mc.volume = settings.value.audioVolume
                    mc.addListener(object : Player.Listener {
                        override fun onIsPlayingChanged(isPlaying: Boolean) {
                            _audioState.value = _audioState.value.copy(isPlaying = isPlaying)
                        }

                        override fun onMediaItemTransition(mediaItem: MediaItem?, reason: Int) {
                            _audioState.value = _audioState.value.copy(
                                currentTrackId = mediaItem?.mediaId,
                                durationMs = mc.duration.coerceAtLeast(0L)
                            )
                        }

                        override fun onShuffleModeEnabledChanged(shuffleModeEnabled: Boolean) {
                            _audioState.value = _audioState.value.copy(shuffle = shuffleModeEnabled)
                        }

                        override fun onRepeatModeChanged(repeatMode: Int) {
                            _audioState.value = _audioState.value.copy(repeatMode = repeatMode)
                        }
                    })
                }
            },
            ContextCompat.getMainExecutor(app)
        )
    }

    private fun startAudioPositionPoller() {
        viewModelScope.launch {
            while (true) {
                delay(500L)
                mediaController?.let { mc ->
                    _audioState.value = _audioState.value.copy(
                        positionMs = mc.currentPosition.coerceAtLeast(0L),
                        durationMs = mc.duration.coerceAtLeast(0L),
                        isPlaying = mc.isPlaying
                    )
                }
            }
        }
    }

    // Tracking controls
    fun startWorkout(mode: ActivityMode) {
        _draftSession.value = null
        TrackingService.start(app, mode)
    }

    fun pauseWorkout() = TrackingService.sendAction(app, TrackingService.ACTION_PAUSE)
    fun resumeWorkout() = TrackingService.sendAction(app, TrackingService.ACTION_RESUME)
    fun finishWorkoutSave() = TrackingService.sendAction(app, TrackingService.ACTION_FINISH_SAVE)
    fun discardWorkout() = TrackingService.sendAction(app, TrackingService.ACTION_DISCARD)

    fun restoreDraft() {
        _draftSession.value = null
        TrackingService.sendAction(app, TrackingService.ACTION_RESTORE_DRAFT)
    }

    fun discardDraft() {
        _draftSession.value = null
        viewModelScope.launch(Dispatchers.IO) { workoutRepo.clearDraftSession() }
    }

    // Local SAF Audio importing (never uses streaming/external URLs)
    fun importLocalAudioUris(uris: List<Uri>) {
        viewModelScope.launch(Dispatchers.IO) {
            val cr = app.contentResolver
            for (uri in uris) {
                runCatching {
                    cr.takePersistableUriPermission(
                        uri,
                        android.content.Intent.FLAG_GRANT_READ_URI_PERMISSION
                    )
                }
                val retriever = MediaMetadataRetriever()
                var title = uri.lastPathSegment?.substringAfterLast('/') ?: "Local Audio"
                var artist = ""
                var album = "Local Device"
                var durationMs = 0L
                runCatching {
                    retriever.setDataSource(app, uri)
                    retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_TITLE)
                        ?.takeIf { it.isNotBlank() }?.let { title = it }
                    retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_ARTIST)
                        ?.takeIf { it.isNotBlank() }?.let { artist = it }
                    retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_ALBUM)
                        ?.takeIf { it.isNotBlank() }?.let { album = it }
                    durationMs = retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION)
                        ?.toLongOrNull() ?: 0L
                }
                runCatching { retriever.release() }

                workoutRepo.saveTrack(
                    LocalTrackEntity(
                        id = "trk-${UUID.randomUUID().toString().take(8)}",
                        uriString = uri.toString(),
                        title = title,
                        artist = artist,
                        album = album,
                        durationMs = durationMs,
                        addedAt = System.currentTimeMillis()
                    )
                )
            }
        }
    }

    fun playTrack(track: LocalTrackEntity, queue: List<LocalTrackEntity>) {
        val mc = mediaController ?: return
        val items = queue.map { t ->
            MediaItem.Builder()
                .setMediaId(t.id)
                .setUri(Uri.parse(t.uriString))
                .setMediaMetadata(
                    MediaMetadata.Builder()
                        .setTitle(t.title)
                        .setArtist(t.artist.ifBlank { "NOVA MUSIC" })
                        .setAlbumTitle(t.album)
                        .build()
                )
                .build()
        }
        val startIndex = queue.indexOfFirst { it.id == track.id }.coerceAtLeast(0)
        mc.setMediaItems(items, startIndex, 0L)
        mc.prepare()
        mc.play()
        _audioState.value = _audioState.value.copy(currentTrackId = track.id, isPlaying = true)
    }

    fun togglePlayPause() {
        val mc = mediaController ?: return
        if (mc.isPlaying) mc.pause() else if (mc.mediaItemCount > 0) mc.play()
    }

    fun seekTo(ms: Long) {
        mediaController?.seekTo(ms.coerceAtLeast(0L))
    }

    fun skipNext() {
        mediaController?.seekToNextMediaItem()
    }

    fun skipPrev() {
        mediaController?.seekToPreviousMediaItem()
    }

    fun toggleShuffle() {
        val mc = mediaController ?: return
        mc.shuffleModeEnabled = !mc.shuffleModeEnabled
    }

    fun cycleRepeat() {
        val mc = mediaController ?: return
        mc.repeatMode = when (mc.repeatMode) {
            Player.REPEAT_MODE_OFF -> Player.REPEAT_MODE_ALL
            Player.REPEAT_MODE_ALL -> Player.REPEAT_MODE_ONE
            else -> Player.REPEAT_MODE_OFF
        }
    }

    fun setVolume(vol: Float) {
        val v = vol.coerceIn(0f, 1f)
        mediaController?.volume = v
        updateSettings { it.copy(audioVolume = v) }
    }

    fun deleteTrack(id: String) {
        viewModelScope.launch(Dispatchers.IO) { workoutRepo.deleteTrack(id) }
    }

    fun createPlaylist(name: String) {
        if (name.isBlank()) return
        viewModelScope.launch(Dispatchers.IO) {
            workoutRepo.savePlaylist(
                PlaylistEntity(
                    id = "pl-${UUID.randomUUID().toString().take(8)}",
                    name = name.trim(),
                    trackIds = emptyList(),
                    createdAt = System.currentTimeMillis()
                )
            )
        }
    }

    fun deletePlaylist(id: String) {
        viewModelScope.launch(Dispatchers.IO) { workoutRepo.deletePlaylist(id) }
    }

    fun addTrackToPlaylist(playlist: PlaylistEntity, trackId: String) {
        if (playlist.trackIds.contains(trackId)) return
        viewModelScope.launch(Dispatchers.IO) {
            workoutRepo.savePlaylist(playlist.copy(trackIds = playlist.trackIds + trackId))
        }
    }

    fun deleteActivity(id: String) {
        viewModelScope.launch(Dispatchers.IO) { workoutRepo.deleteActivity(id) }
    }

    fun createChallenge(title: String, targetKm: Double, mode: String) {
        if (title.isBlank() || targetKm <= 0.0) return
        viewModelScope.launch(Dispatchers.IO) {
            workoutRepo.saveChallenge(
                ChallengeEntity(
                    id = "ch-${UUID.randomUUID().toString().take(8)}",
                    titleAr = title.trim(),
                    titleEn = title.trim(),
                    targetKm = targetKm,
                    mode = mode,
                    isDefault = false,
                    createdAt = System.currentTimeMillis()
                )
            )
        }
    }

    fun deleteChallenge(id: String) {
        viewModelScope.launch(Dispatchers.IO) { workoutRepo.deleteChallenge(id) }
    }

    fun updateSettings(transform: (UserSettings) -> UserSettings) {
        viewModelScope.launch { settingsRepo.update(transform) }
    }

    override fun onCleared() {
        controllerFuture?.let { MediaController.releaseFuture(it) }
        super.onCleared()
    }
}
