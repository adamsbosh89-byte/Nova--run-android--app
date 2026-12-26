package com.novarun.app.data.prefs

import android.content.Context
import androidx.datastore.preferences.core.*
import androidx.datastore.preferences.preferencesDataStore
import com.novarun.app.domain.UserSettings
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map

private val Context.dataStore by preferencesDataStore(name = "nova_run_settings")

class SettingsRepository(private val context: Context) {
    private object Keys {
        val LANGUAGE = stringPreferencesKey("language")
        val DARK_THEME = booleanPreferencesKey("dark_theme")
        val VOICE_COACH = booleanPreferencesKey("voice_coach")
        val GPS_MAX_ACCURACY = floatPreferencesKey("gps_max_accuracy")
        val DAILY_STEP_GOAL = intPreferencesKey("daily_step_goal")
        val DAILY_DISTANCE_GOAL = floatPreferencesKey("daily_distance_goal")
        val PROFILE_NAME = stringPreferencesKey("profile_name")
        val AGE = intPreferencesKey("age")
        val HEIGHT_CM = intPreferencesKey("height_cm")
        val WEIGHT_KG = intPreferencesKey("weight_kg")
        val AUDIO_VOLUME = floatPreferencesKey("audio_volume")
    }

    val settingsFlow: Flow<UserSettings> = context.dataStore.data.map { p ->
        UserSettings(
            language = p[Keys.LANGUAGE] ?: "ar",
            darkTheme = p[Keys.DARK_THEME] ?: true,
            voiceCoachEnabled = p[Keys.VOICE_COACH] ?: true,
            gpsMaxAccuracyM = p[Keys.GPS_MAX_ACCURACY] ?: 35f,
            dailyStepGoal = p[Keys.DAILY_STEP_GOAL] ?: 8000,
            dailyDistanceGoalKm = p[Keys.DAILY_DISTANCE_GOAL] ?: 5f,
            profileName = p[Keys.PROFILE_NAME] ?: "",
            age = p[Keys.AGE],
            heightCm = p[Keys.HEIGHT_CM],
            weightKg = p[Keys.WEIGHT_KG],
            audioVolume = p[Keys.AUDIO_VOLUME] ?: 0.9f
        )
    }

    suspend fun update(transform: (UserSettings) -> UserSettings) {
        context.dataStore.edit { p ->
            val current = UserSettings(
                language = p[Keys.LANGUAGE] ?: "ar",
                darkTheme = p[Keys.DARK_THEME] ?: true,
                voiceCoachEnabled = p[Keys.VOICE_COACH] ?: true,
                gpsMaxAccuracyM = p[Keys.GPS_MAX_ACCURACY] ?: 35f,
                dailyStepGoal = p[Keys.DAILY_STEP_GOAL] ?: 8000,
                dailyDistanceGoalKm = p[Keys.DAILY_DISTANCE_GOAL] ?: 5f,
                profileName = p[Keys.PROFILE_NAME] ?: "",
                age = p[Keys.AGE],
                heightCm = p[Keys.HEIGHT_CM],
                weightKg = p[Keys.WEIGHT_KG],
                audioVolume = p[Keys.AUDIO_VOLUME] ?: 0.9f
            )
            val next = transform(current)
            p[Keys.LANGUAGE] = next.language
            p[Keys.DARK_THEME] = next.darkTheme
            p[Keys.VOICE_COACH] = next.voiceCoachEnabled
            p[Keys.GPS_MAX_ACCURACY] = next.gpsMaxAccuracyM
            p[Keys.DAILY_STEP_GOAL] = next.dailyStepGoal
            p[Keys.DAILY_DISTANCE_GOAL] = next.dailyDistanceGoalKm
            p[Keys.PROFILE_NAME] = next.profileName
            if (next.age != null) p[Keys.AGE] = next.age else p.remove(Keys.AGE)
            if (next.heightCm != null) p[Keys.HEIGHT_CM] = next.heightCm else p.remove(Keys.HEIGHT_CM)
            if (next.weightKg != null) p[Keys.WEIGHT_KG] = next.weightKg else p.remove(Keys.WEIGHT_KG)
            p[Keys.AUDIO_VOLUME] = next.audioVolume
        }
    }
}
