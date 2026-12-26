package com.novarun.app

import android.app.Application
import android.app.NotificationChannel
import android.app.NotificationManager
import android.os.Build
import com.novarun.app.data.db.NovaDatabase
import com.novarun.app.data.prefs.SettingsRepository
import com.novarun.app.data.repo.WorkoutRepository
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import org.osmdroid.config.Configuration

class NovaRunApplication : Application() {
    val database by lazy { NovaDatabase.getInstance(this) }
    val workoutRepository by lazy { WorkoutRepository(database.dao()) }
    val settingsRepository by lazy { SettingsRepository(this) }
    private val appScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)

    override fun onCreate() {
        super.onCreate()
        Configuration.getInstance().userAgentValue = packageName
        createNotificationChannels()
        appScope.launch {
            workoutRepository.ensureDefaultChallenges()
        }
    }

    private fun createNotificationChannels() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val manager = getSystemService(NotificationManager::class.java)
            val trackingChannel = NotificationChannel(
                CHANNEL_TRACKING,
                getString(R.string.tracking_channel_name),
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = getString(R.string.tracking_channel_desc)
                setShowBadge(false)
            }
            val musicChannel = NotificationChannel(
                CHANNEL_MUSIC,
                getString(R.string.music_channel_name),
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = getString(R.string.music_channel_desc)
                setShowBadge(false)
            }
            manager.createNotificationChannel(trackingChannel)
            manager.createNotificationChannel(musicChannel)
        }
    }

    companion object {
        const val CHANNEL_TRACKING = "nova_tracking_channel"
        const val CHANNEL_MUSIC = "nova_music_channel"
    }
}
