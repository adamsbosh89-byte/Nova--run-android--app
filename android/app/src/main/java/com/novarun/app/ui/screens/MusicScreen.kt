package com.novarun.app.ui.screens

import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.media3.common.Player
import com.novarun.app.data.db.LocalTrackEntity
import com.novarun.app.data.db.PlaylistEntity
import com.novarun.app.domain.MetricsUtils
import com.novarun.app.domain.UserSettings
import com.novarun.app.ui.state.AudioUiState
import com.novarun.app.ui.theme.NovaNeon
import com.novarun.app.ui.theme.NovaNeonDeep
import com.novarun.app.ui.theme.NovaObsidian

@Composable
fun MusicScreen(
    settings: UserSettings,
    tracks: List<LocalTrackEntity>,
    playlists: List<PlaylistEntity>,
    audioState: AudioUiState,
    onImportUris: (List<Uri>) -> Unit,
    onPlayTrack: (LocalTrackEntity, List<LocalTrackEntity>) -> Unit,
    onTogglePlayPause: () -> Unit,
    onSeek: (Long) -> Unit,
    onPrev: () -> Unit,
    onNext: () -> Unit,
    onShuffle: () -> Unit,
    onRepeat: () -> Unit,
    onVolume: (Float) -> Unit,
    onDeleteTrack: (String) -> Unit,
    onCreatePlaylist: (String) -> Unit,
    onDeletePlaylist: (String) -> Unit
) {
    val isAr = settings.language == "ar"
    val accent = if (settings.darkTheme) NovaNeon else NovaNeonDeep
    var showPlaylists by remember { mutableStateOf(false) }
    var newPlName by remember { mutableStateOf("") }

    // Android Storage Access Framework (SAF) local audio picker — zero external streaming
    val safPicker = rememberLauncherForActivityResult(
        ActivityResultContracts.OpenMultipleDocuments()
    ) { uris ->
        if (uris.isNotEmpty()) onImportUris(uris)
    }

    val currentTrack = tracks.firstOrNull { it.id == audioState.currentTrackId }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column {
                Text("NOVA MUSIC", style = MaterialTheme.typography.headlineMedium)
                Text(
                    if (isAr) "ملفات الهاتف المحلية فقط — دون بث خارجي"
                    else "Local audio files only — zero streaming",
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
            Button(
                onClick = { safPicker.launch(arrayOf("audio/*")) },
                colors = ButtonDefaults.buttonColors(containerColor = NovaNeon, contentColor = NovaObsidian)
            ) {
                Icon(Icons.Filled.FolderOpen, contentDescription = null)
                Spacer(Modifier.width(6.dp))
                Text(if (isAr) "إضافة" else "Add")
            }
        }

        // Now Playing Card
        Surface(
            shape = RoundedCornerShape(22.dp),
            color = MaterialTheme.colorScheme.surface,
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(
                    currentTrack?.title ?: if (isAr) "لا يوجد مقطع قيد التشغيل" else "Nothing playing",
                    style = MaterialTheme.typography.titleMedium,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                Text(
                    currentTrack?.artist?.ifBlank { if (isAr) "ملف محلي" else "Local File" }
                        ?: if (isAr) "اختر ملفاً صوتياً من جهازك" else "Pick an audio file from your phone",
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                val maxDur = (audioState.durationMs.coerceAtLeast(1L)).toFloat()
                Slider(
                    value = audioState.positionMs.toFloat().coerceIn(0f, maxDur),
                    onValueChange = { onSeek(it.toLong()) },
                    valueRange = 0f..maxDur
                )
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text(MetricsUtils.formatDuration(audioState.positionMs / 1000L), style = MaterialTheme.typography.labelSmall)
                    Text(MetricsUtils.formatDuration(audioState.durationMs / 1000L), style = MaterialTheme.typography.labelSmall)
                }
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceEvenly,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    IconButton(onClick = onShuffle) {
                        Icon(
                            Icons.Filled.Shuffle,
                            contentDescription = "Shuffle",
                            tint = if (audioState.shuffle) accent else MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                    IconButton(onClick = onPrev) { Icon(Icons.Filled.SkipPrevious, contentDescription = "Previous") }
                    FilledIconButton(
                        onClick = onTogglePlayPause,
                        colors = IconButtonDefaults.filledIconButtonColors(containerColor = NovaNeon, contentColor = NovaObsidian),
                        modifier = Modifier.size(54.dp)
                    ) {
                        Icon(
                            if (audioState.isPlaying) Icons.Filled.Pause else Icons.Filled.PlayArrow,
                            contentDescription = "Play/Pause"
                        )
                    }
                    IconButton(onClick = onNext) { Icon(Icons.Filled.SkipNext, contentDescription = "Next") }
                    IconButton(onClick = onRepeat) {
                        Icon(
                            if (audioState.repeatMode == Player.REPEAT_MODE_ONE) Icons.Filled.RepeatOne else Icons.Filled.Repeat,
                            contentDescription = "Repeat",
                            tint = if (audioState.repeatMode != Player.REPEAT_MODE_OFF) accent else MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Icon(Icons.Filled.VolumeUp, contentDescription = null, modifier = Modifier.size(18.dp))
                    Slider(
                        value = settings.audioVolume,
                        onValueChange = onVolume,
                        modifier = Modifier.weight(1f)
                    )
                }
            }
        }

        // Toggle Tracks / Playlists
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
            Button(
                onClick = { showPlaylists = false },
                modifier = Modifier.weight(1f),
                colors = ButtonDefaults.buttonColors(
                    containerColor = if (!showPlaylists) NovaNeon else MaterialTheme.colorScheme.surface,
                    contentColor = if (!showPlaylists) NovaObsidian else MaterialTheme.colorScheme.onSurface
                )
            ) { Text(if (isAr) "المقاطع (${tracks.size})" else "Tracks (${tracks.size})") }
            Button(
                onClick = { showPlaylists = true },
                modifier = Modifier.weight(1f),
                colors = ButtonDefaults.buttonColors(
                    containerColor = if (showPlaylists) NovaNeon else MaterialTheme.colorScheme.surface,
                    contentColor = if (showPlaylists) NovaObsidian else MaterialTheme.colorScheme.onSurface
                )
            ) { Text(if (isAr) "القوائم (${playlists.size})" else "Playlists (${playlists.size})") }
        }

        if (!showPlaylists) {
            LazyColumn(
                modifier = Modifier.weight(1f),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                items(tracks, key = { it.id }) { track ->
                    Surface(
                        shape = RoundedCornerShape(16.dp),
                        color = MaterialTheme.colorScheme.surface,
                        border = BorderStroke(
                            1.dp,
                            if (track.id == audioState.currentTrackId) accent else MaterialTheme.colorScheme.outline
                        ),
                        modifier = Modifier
                            .fillMaxWidth()
                            .clickable { onPlayTrack(track, tracks) }
                    ) {
                        Row(
                            modifier = Modifier.padding(12.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(track.title, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                                Text(
                                    "${track.artist.ifBlank { if (isAr) "ملف محلي" else "Local File" }} · ${MetricsUtils.formatDuration(track.durationMs / 1000L)}",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                            IconButton(onClick = { onDeleteTrack(track.id) }) {
                                Icon(Icons.Filled.Delete, contentDescription = "Delete")
                            }
                        }
                    }
                }
            }
        } else {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                OutlinedTextField(
                    value = newPlName,
                    onValueChange = { newPlName = it },
                    placeholder = { Text(if (isAr) "اسم القائمة" else "Playlist name") },
                    modifier = Modifier.weight(1f),
                    singleLine = true
                )
                Button(
                    onClick = {
                        onCreatePlaylist(newPlName)
                        newPlName = ""
                    }
                ) { Text(if (isAr) "إنشاء" else "Create") }
            }
            LazyColumn(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                items(playlists, key = { it.id }) { pl ->
                    Surface(
                        shape = RoundedCornerShape(16.dp),
                        color = MaterialTheme.colorScheme.surface,
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(
                            modifier = Modifier.padding(14.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Column {
                                Text(pl.name, fontWeight = FontWeight.Bold)
                                Text("${pl.trackIds.size} tracks", style = MaterialTheme.typography.labelSmall)
                            }
                            IconButton(onClick = { onDeletePlaylist(pl.id) }) {
                                Icon(Icons.Filled.Delete, contentDescription = "Delete")
                            }
                        }
                    }
                }
            }
        }
    }
}
