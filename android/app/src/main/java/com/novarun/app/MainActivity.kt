package com.novarun.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.compose.foundation.layout.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.novarun.app.domain.ActivityMode
import com.novarun.app.ui.components.NovaBrandMark
import com.novarun.app.ui.screens.*
import com.novarun.app.ui.state.NovaRunViewModel
import com.novarun.app.ui.theme.NovaNeon
import com.novarun.app.ui.theme.NovaNeonDeep
import com.novarun.app.ui.theme.NovaRunTheme

class MainActivity : ComponentActivity() {
    private val viewModel: NovaRunViewModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            val settings by viewModel.settings.collectAsStateWithLifecycle()
            val activities by viewModel.activities.collectAsStateWithLifecycle()
            val challenges by viewModel.challenges.collectAsStateWithLifecycle()
            val tracks by viewModel.tracks.collectAsStateWithLifecycle()
            val playlists by viewModel.playlists.collectAsStateWithLifecycle()
            val trackingState by viewModel.trackingState.collectAsStateWithLifecycle()
            val audioState by viewModel.audioState.collectAsStateWithLifecycle()
            val draft by viewModel.draftSession.collectAsStateWithLifecycle()

            val isAr = settings.language == "ar"
            var currentTab by remember { mutableStateOf(0) }
            var selectedMode by remember { mutableStateOf(ActivityMode.RUN) }

            NovaRunTheme(darkTheme = settings.darkTheme, isRtl = isAr) {
                Scaffold(
                    topBar = {
                        Surface(
                            color = MaterialTheme.colorScheme.background,
                            tonalElevation = 0.dp
                        ) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .statusBarsPadding()
                                    .height(54.dp)
                                    .padding(horizontal = 16.dp),
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                NovaBrandMark(darkTheme = settings.darkTheme)
                                TextButton(
                                    onClick = {
                                        viewModel.updateSettings {
                                            it.copy(language = if (isAr) "en" else "ar")
                                        }
                                    }
                                ) {
                                    Text(if (isAr) "EN" else "AR")
                                }
                            }
                        }
                    },
                    bottomBar = {
                        NavigationBar(
                            containerColor = MaterialTheme.colorScheme.surface
                        ) {
                            val accent = if (settings.darkTheme) NovaNeon else NovaNeonDeep
                            val navItems = listOf(
                                Triple(0, if (isAr) "الرئيسية" else "Home", Icons.Filled.Home),
                                Triple(1, if (isAr) "التتبع" else "Track", Icons.Filled.Navigation),
                                Triple(2, if (isAr) "الموسيقى" else "Music", Icons.Filled.MusicNote),
                                Triple(3, if (isAr) "النشاط" else "Activity", Icons.Filled.BarChart),
                                Triple(4, if (isAr) "المزيد" else "More", Icons.Filled.Settings)
                            )
                            navItems.forEach { (idx, label, icon) ->
                                NavigationBarItem(
                                    selected = currentTab == idx,
                                    onClick = { currentTab = idx },
                                    icon = { Icon(icon, contentDescription = label) },
                                    label = { Text(label) },
                                    colors = NavigationBarItemDefaults.colors(
                                        selectedIconColor = accent,
                                        selectedTextColor = accent
                                    )
                                )
                            }
                        }
                    }
                ) { innerPadding ->
                    Box(modifier = Modifier.padding(innerPadding).fillMaxSize()) {
                        when (currentTab) {
                            0 -> HomeScreen(
                                settings = settings,
                                activities = activities,
                                draft = draft,
                                onStartMode = { mode ->
                                    selectedMode = mode
                                    currentTab = 1
                                },
                                onOpenActivity = { currentTab = 3 },
                                onRestoreDraft = {
                                    viewModel.restoreDraft()
                                    currentTab = 1
                                },
                                onDiscardDraft = { viewModel.discardDraft() }
                            )
                            1 -> TrackScreen(
                                settings = settings,
                                state = trackingState,
                                selectedMode = selectedMode,
                                onModeChange = { selectedMode = it },
                                onStart = { viewModel.startWorkout(it) },
                                onPause = { viewModel.pauseWorkout() },
                                onResume = { viewModel.resumeWorkout() },
                                onFinishSave = {
                                    viewModel.finishWorkoutSave()
                                    currentTab = 3
                                },
                                onDiscard = { viewModel.discardWorkout() }
                            )
                            2 -> MusicScreen(
                                settings = settings,
                                tracks = tracks,
                                playlists = playlists,
                                audioState = audioState,
                                onImportUris = { viewModel.importLocalAudioUris(it) },
                                onPlayTrack = { t, q -> viewModel.playTrack(t, q) },
                                onTogglePlayPause = { viewModel.togglePlayPause() },
                                onSeek = { viewModel.seekTo(it) },
                                onPrev = { viewModel.skipPrev() },
                                onNext = { viewModel.skipNext() },
                                onShuffle = { viewModel.toggleShuffle() },
                                onRepeat = { viewModel.cycleRepeat() },
                                onVolume = { viewModel.setVolume(it) },
                                onDeleteTrack = { viewModel.deleteTrack(it) },
                                onCreatePlaylist = { viewModel.createPlaylist(it) },
                                onDeletePlaylist = { viewModel.deletePlaylist(it) }
                            )
                            3 -> ActivityScreen(
                                settings = settings,
                                activities = activities,
                                onDeleteActivity = { viewModel.deleteActivity(it) }
                            )
                            4 -> MoreScreen(
                                settings = settings,
                                challenges = challenges,
                                activities = activities,
                                onUpdateSettings = { viewModel.updateSettings(it) },
                                onCreateChallenge = { t, km, m -> viewModel.createChallenge(t, km, m) },
                                onDeleteChallenge = { viewModel.deleteChallenge(it) }
                            )
                        }
                    }
                }
            }
        }
    }
}
