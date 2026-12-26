package com.novarun.app.service

import android.Manifest
import android.annotation.SuppressLint
import android.app.Notification
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.location.Location
import android.os.Build
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.speech.tts.TextToSpeech
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat
import com.google.android.gms.location.*
import com.novarun.app.MainActivity
import com.novarun.app.NovaRunApplication
import com.novarun.app.R
import com.novarun.app.data.db.ActiveSessionDraftEntity
import com.novarun.app.data.db.ActivityEntity
import com.novarun.app.domain.*
import kotlinx.coroutines.*
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import java.util.*
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.atomic.AtomicLong

class TrackingService : Service(), SensorEventListener, TextToSpeech.OnInitListener {

    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private lateinit var fusedClient: FusedLocationProviderClient
    private lateinit var sensorManager: SensorManager
    private var wakeLock: PowerManager.WakeLock? = null
    private var tts: TextToSpeech? = null
    private var ttsReady = false

    private var timerJob: Job? = null
    private var settings = UserSettings()

    // Draft write serialization to guarantee newer snapshots are never overwritten by older writes
    private val draftMutex = Mutex()
    private val draftSeq = AtomicLong(0L)
    private val lastPersistedSeq = AtomicLong(0L)
    private val isFinishing = AtomicBoolean(false)

    // Session state counters
    private var sessionId: String? = null
    private var startedAt = 0L
    private var lastSplitKm = 0
    private var lastSplitElapsedSec = 0L
    private var accuracySum = 0.0
    private var accuracyCount = 0
    private var lastFixTimeMs = 0L

    // Step counter baseline to prevent double counting across sensor events
    private var stepCounterBaseline: Float? = null
    private var stepsBeforePause = 0
    private var usingStepCounter = false
    private var usingStepDetector = false

    private val locationCallback = object : LocationCallback() {
        override fun onLocationResult(result: LocationResult) {
            val location = result.lastLocation ?: return
            handleNewLocation(location)
        }

        override fun onLocationAvailability(availability: LocationAvailability) {
            if (!availability.isLocationAvailable && _state.value.phase == SessionPhase.RUNNING) {
                _state.value = _state.value.copy(
                    gpsStatus = GpsSignalStatus.LOST,
                    currentSpeedKmh = 0.0
                )
            }
        }
    }

    override fun onCreate() {
        super.onCreate()
        fusedClient = LocationServices.getFusedLocationProviderClient(this)
        sensorManager = getSystemService(Context.SENSOR_SERVICE) as SensorManager
        tts = TextToSpeech(this, this)
        serviceScope.launch {
            val app = application as NovaRunApplication
            app.settingsRepository.settingsFlow.collect { s -> settings = s }
        }
    }

    override fun onInit(status: Int) {
        ttsReady = status == TextToSpeech.SUCCESS
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        // Recover interrupted session cleanly if the OS killed & restarted this sticky service
        if (intent == null) {
            restoreDraft(stopIfEmpty = true)
            return START_STICKY
        }

        when (intent.action) {
            ACTION_START -> {
                val modeKey = intent.getStringExtra(EXTRA_MODE) ?: ActivityMode.RUN.key
                startWorkout(ActivityMode.fromKey(modeKey))
            }
            ACTION_PAUSE -> pauseWorkout()
            ACTION_RESUME -> resumeWorkout()
            ACTION_FINISH_SAVE -> finishWorkout(save = true)
            ACTION_DISCARD -> finishWorkout(save = false)
            ACTION_RESTORE_DRAFT -> restoreDraft(stopIfEmpty = true)
        }
        return START_STICKY
    }

    private fun startWorkout(mode: ActivityMode) {
        if (_state.value.phase != SessionPhase.IDLE || isFinishing.get()) return
        val newId = "act-${System.currentTimeMillis()}-${UUID.randomUUID().toString().take(6)}"
        sessionId = newId
        startedAt = System.currentTimeMillis()
        lastSplitKm = 0
        lastSplitElapsedSec = 0L
        accuracySum = 0.0
        accuracyCount = 0
        stepCounterBaseline = null
        stepsBeforePause = 0
        draftSeq.set(0L)
        lastPersistedSeq.set(0L)

        _state.value = TrackingSnapshot(
            sessionId = newId,
            mode = mode,
            phase = SessionPhase.RUNNING,
            startedAt = startedAt,
            gpsStatus = GpsSignalStatus.SEARCHING
        )

        if (!promoteToForeground()) {
            sessionId = null
            _state.value = TrackingSnapshot(
                gpsStatus = GpsSignalStatus.DENIED,
                lastError = if (settings.language == "ar") {
                    "يرجى منح إذن الموقع لبدء التتبع."
                } else {
                    "Please grant location permission to start tracking."
                }
            )
            stopSelf()
            return
        }
        acquireWakeLock()
        startLocationUpdates()
        startStepSensors()
        startTimerLoop()
        persistDraftAsync()
    }

    private fun restoreDraft(stopIfEmpty: Boolean) {
        serviceScope.launch {
            val app = application as NovaRunApplication
            val draft = withContext(Dispatchers.IO) { app.workoutRepository.getDraftSession() }
            if (draft == null) {
                if (stopIfEmpty && _state.value.phase == SessionPhase.IDLE) {
                    stopSelf()
                }
                return@launch
            }

            sessionId = draft.sessionId
            startedAt = draft.startedAt
            lastSplitKm = draft.lastSplitKm
            lastSplitElapsedSec = draft.lastSplitElapsedSec
            stepsBeforePause = draft.steps
            accuracySum = draft.accuracySum
            accuracyCount = draft.accuracyCount
            stepCounterBaseline = null

            val mode = ActivityMode.fromKey(draft.mode)
            _state.value = TrackingSnapshot(
                sessionId = draft.sessionId,
                mode = mode,
                phase = SessionPhase.PAUSED,
                startedAt = draft.startedAt,
                elapsedSec = draft.elapsedSec,
                distanceKm = draft.distanceKm,
                maxSpeedKmh = draft.maxSpeedKmh,
                steps = draft.steps,
                route = draft.route,
                splits = draft.splits,
                gpsRejectedPoints = draft.gpsRejectedPoints,
                isApproximateLocation = draft.isApproximateLocation,
                calories = MetricsUtils.estimateCalories(
                    mode,
                    draft.elapsedSec,
                    draft.distanceKm,
                    settings.weightKg
                )
            )
            promoteToForeground()
            updateNotification()
        }
    }

    private fun pauseWorkout() {
        if (_state.value.phase != SessionPhase.RUNNING || isFinishing.get()) return
        stepsBeforePause = _state.value.steps
        stepCounterBaseline = null
        _state.value = _state.value.copy(
            phase = SessionPhase.PAUSED,
            currentSpeedKmh = 0.0,
            stepStatus = StepSensorStatus.IDLE
        )
        fusedClient.removeLocationUpdates(locationCallback)
        sensorManager.unregisterListener(this)
        timerJob?.cancel()
        releaseWakeLock()
        updateNotification()
        persistDraftAsync()
    }

    private fun resumeWorkout() {
        if (_state.value.phase != SessionPhase.PAUSED || isFinishing.get()) return
        stepCounterBaseline = null
        _state.value = _state.value.copy(
            phase = SessionPhase.RUNNING,
            gpsStatus = GpsSignalStatus.SEARCHING
        )
        promoteToForeground()
        acquireWakeLock()
        startLocationUpdates()
        startStepSensors()
        startTimerLoop()
        updateNotification()
        persistDraftAsync()
    }

    /**
     * Awaits Room save + draft clear inside NonCancellable context BEFORE stopping service.
     * Prevents data loss caused by stopSelf() cancelling serviceScope prematurely.
     */
    private fun finishWorkout(save: Boolean) {
        if (!isFinishing.compareAndSet(false, true)) return

        timerJob?.cancel()
        fusedClient.removeLocationUpdates(locationCallback)
        sensorManager.unregisterListener(this)
        releaseWakeLock()

        val snap = _state.value
        val activeId = sessionId
        val activeStartedAt = startedAt
        val avgAccM = if (accuracyCount > 0) (accuracySum / accuracyCount).toInt() else null
        val stepSource = when {
            usingStepCounter -> "step_counter"
            usingStepDetector -> "step_detector"
            else -> "unavailable"
        }
        val app = application as NovaRunApplication

        _state.value = snap.copy(isSaving = true, currentSpeedKmh = 0.0)

        serviceScope.launch {
            try {
                withContext(NonCancellable + Dispatchers.IO) {
                    draftMutex.withLock {
                        if (save && activeId != null) {
                            val title = if (snap.mode == ActivityMode.RUN) {
                                if (settings.language == "ar") "جولة جري" else "Run Session"
                            } else {
                                if (settings.language == "ar") "جولة مشي" else "Walk Session"
                            }
                            val entity = ActivityEntity(
                                id = activeId,
                                mode = snap.mode.key,
                                title = title,
                                startedAt = activeStartedAt,
                                endedAt = System.currentTimeMillis(),
                                durationSec = snap.elapsedSec,
                                distanceKm = snap.distanceKm,
                                avgSpeedKmh = snap.avgSpeedKmh,
                                maxSpeedKmh = snap.maxSpeedKmh,
                                avgPaceSecPerKm = snap.avgPaceSecPerKm,
                                bestPaceSecPerKm = snap.bestPaceSecPerKm,
                                steps = snap.steps,
                                calories = snap.calories,
                                route = snap.route,
                                splits = snap.splits,
                                stepSource = stepSource,
                                gpsRejectedPoints = snap.gpsRejectedPoints,
                                avgGpsAccuracyM = avgAccM
                            )
                            app.workoutRepository.saveActivity(entity)
                        }
                        app.workoutRepository.clearDraftSession()
                    }
                }
            } finally {
                sessionId = null
                _state.value = TrackingSnapshot()
                isFinishing.set(false)
                stopForeground(STOP_FOREGROUND_REMOVE)
                stopSelf()
            }
        }
    }

    private fun promoteToForeground(): Boolean {
        val notification = buildNotification()
        return try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(
                    NOTIFICATION_ID,
                    notification,
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION
                )
            } else {
                startForeground(NOTIFICATION_ID, notification)
            }
            true
        } catch (_: SecurityException) {
            _state.value = _state.value.copy(
                gpsStatus = GpsSignalStatus.DENIED,
                lastError = if (settings.language == "ar") {
                    "يرجى منح إذن الموقع لبدء التتبع."
                } else {
                    "Please grant location permission to start tracking."
                }
            )
            false
        }
    }

    private fun buildNotification(): Notification {
        val snap = _state.value
        val openIntent = PendingIntent.getActivity(
            this,
            0,
            Intent(this, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_SINGLE_TOP
            },
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val title = when {
            snap.phase == SessionPhase.PAUSED -> getString(R.string.notif_paused)
            snap.mode == ActivityMode.RUN -> getString(R.string.notif_tracking_run)
            else -> getString(R.string.notif_tracking_walk)
        }
        val text = "${MetricsUtils.formatKm(snap.distanceKm)} km · ${MetricsUtils.formatDuration(snap.elapsedSec)} · ${snap.steps}"

        val toggleActionIntent = Intent(this, TrackingService::class.java).apply {
            action = if (snap.phase == SessionPhase.RUNNING) ACTION_PAUSE else ACTION_RESUME
        }
        val togglePi = PendingIntent.getService(
            this,
            1,
            toggleActionIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val stopIntent = Intent(this, TrackingService::class.java).apply {
            action = ACTION_FINISH_SAVE
        }
        val stopPi = PendingIntent.getService(
            this,
            2,
            stopIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        return NotificationCompat.Builder(this, NovaRunApplication.CHANNEL_TRACKING)
            .setSmallIcon(R.drawable.ic_nova_logo)
            .setContentTitle(title)
            .setContentText(text)
            .setContentIntent(openIntent)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .addAction(
                0,
                if (snap.phase == SessionPhase.RUNNING) getString(R.string.notif_pause) else getString(R.string.notif_resume),
                togglePi
            )
            .addAction(0, getString(R.string.notif_stop), stopPi)
            .build()
    }

    private fun updateNotification() {
        val manager = NotificationManagerCompat.from(this)
        if (!manager.areNotificationsEnabled()) return
        try {
            manager.notify(NOTIFICATION_ID, buildNotification())
        } catch (_: SecurityException) {
            // Gracefully ignore when POST_NOTIFICATIONS is revoked on Android 13+
        }
    }

    @SuppressLint("MissingPermission")
    private fun startLocationUpdates() {
        val fineGranted = ContextCompat.checkSelfPermission(
            this,
            Manifest.permission.ACCESS_FINE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED
        val coarseGranted = ContextCompat.checkSelfPermission(
            this,
            Manifest.permission.ACCESS_COARSE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED

        if (!fineGranted && !coarseGranted) {
            _state.value = _state.value.copy(
                gpsStatus = GpsSignalStatus.DENIED,
                isApproximateLocation = false
            )
            return
        }

        val isApproxOnly = !fineGranted && coarseGranted
        _state.value = _state.value.copy(isApproximateLocation = isApproxOnly)

        val priority = if (isApproxOnly) {
            Priority.PRIORITY_BALANCED_POWER_ACCURACY
        } else {
            Priority.PRIORITY_HIGH_ACCURACY
        }

        val request = LocationRequest.Builder(priority, if (isApproxOnly) 3000L else 1500L)
            .setMinUpdateIntervalMillis(if (isApproxOnly) 2000L else 1000L)
            .setMinUpdateDistanceMeters(if (isApproxOnly) 10f else 2f)
            .setWaitForAccurateLocation(false)
            .build()

        lastFixTimeMs = System.currentTimeMillis()
        try {
            fusedClient.requestLocationUpdates(request, locationCallback, Looper.getMainLooper())
        } catch (_: SecurityException) {
            _state.value = _state.value.copy(
                gpsStatus = GpsSignalStatus.DENIED,
                lastError = if (settings.language == "ar") {
                    "يرجى منح إذن الموقع لبدء التتبع."
                } else {
                    "Please grant location permission to start tracking."
                }
            )
        }
    }

    private fun startStepSensors() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            val granted = ContextCompat.checkSelfPermission(
                this,
                Manifest.permission.ACTIVITY_RECOGNITION
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) {
                // Keep workout active with GPS + timer; clearly expose unavailable steps
                usingStepCounter = false
                usingStepDetector = false
                _state.value = _state.value.copy(stepStatus = StepSensorStatus.DENIED)
                return
            }
        }

        val counter = sensorManager.getDefaultSensor(Sensor.TYPE_STEP_COUNTER)
        if (counter != null) {
            usingStepCounter = true
            usingStepDetector = false
            sensorManager.registerListener(this, counter, SensorManager.SENSOR_DELAY_NORMAL)
            _state.value = _state.value.copy(stepStatus = StepSensorStatus.ACTIVE_COUNTER)
            return
        }

        val detector = sensorManager.getDefaultSensor(Sensor.TYPE_STEP_DETECTOR)
        if (detector != null) {
            usingStepCounter = false
            usingStepDetector = true
            sensorManager.registerListener(this, detector, SensorManager.SENSOR_DELAY_NORMAL)
            _state.value = _state.value.copy(stepStatus = StepSensorStatus.ACTIVE_DETECTOR)
            return
        }

        usingStepCounter = false
        usingStepDetector = false
        _state.value = _state.value.copy(stepStatus = StepSensorStatus.UNAVAILABLE)
    }

    override fun onSensorChanged(event: SensorEvent?) {
        if (event == null || _state.value.phase != SessionPhase.RUNNING) return
        when (event.sensor.type) {
            Sensor.TYPE_STEP_COUNTER -> {
                val totalSinceBoot = event.values.firstOrNull() ?: return
                if (stepCounterBaseline == null) {
                    stepCounterBaseline = totalSinceBoot
                }
                val sessionDelta = (totalSinceBoot - (stepCounterBaseline ?: totalSinceBoot))
                    .toInt()
                    .coerceAtLeast(0)
                val newSteps = stepsBeforePause + sessionDelta
                _state.value = _state.value.copy(steps = newSteps)
            }
            Sensor.TYPE_STEP_DETECTOR -> {
                if (event.values.firstOrNull() == 1.0f) {
                    _state.value = _state.value.copy(steps = _state.value.steps + 1)
                }
            }
        }
    }

    override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) = Unit

    private fun handleNewLocation(location: Location) {
        if (_state.value.phase != SessionPhase.RUNNING || isFinishing.get()) return
        val acc = location.accuracy
        lastFixTimeMs = System.currentTimeMillis()

        val signal = when {
            !acc.isFinite() || acc <= 0f -> GpsSignalStatus.WEAK
            acc <= 15f -> GpsSignalStatus.GOOD
            acc <= settings.gpsMaxAccuracyM -> GpsSignalStatus.FAIR
            else -> GpsSignalStatus.WEAK
        }

        val next = GpsPoint(
            lat = location.latitude,
            lng = location.longitude,
            accuracy = acc,
            timestamp = location.time,
            speedMs = if (location.hasSpeed()) location.speed else null,
            altitude = if (location.hasAltitude()) location.altitude else null
        )

        val current = _state.value
        val prev = current.route.lastOrNull()
        val effectiveMaxAcc = if (current.isApproximateLocation) {
            maxOf(settings.gpsMaxAccuracyM, 150f)
        } else {
            settings.gpsMaxAccuracyM
        }
        val check = MetricsUtils.evaluateGpsSegment(prev, next, current.mode, effectiveMaxAcc)

        if (!check.accepted) {
            val rejectedInc = if (check.reason == "spike" || check.reason == "low_accuracy") 1 else 0
            _state.value = current.copy(
                gpsStatus = signal,
                gpsAccuracyM = acc,
                gpsRejectedPoints = current.gpsRejectedPoints + rejectedInc
            )
            return
        }

        // Accumulate GPS accuracy ONLY for accepted points (Bug #5 fix)
        accuracySum += acc
        accuracyCount += 1

        val newDistKm = current.distanceKm + (check.deltaMeters / 1000.0)
        val instKmh = if (location.hasSpeed() && location.speed in 0f..15f) {
            location.speed * 3.6
        } else {
            check.speedMs * 3.6
        }
        val newMaxSpeed = maxOf(current.maxSpeedKmh, instKmh)
        val newRoute = current.route + next
        val newSplits = current.splits.toMutableList()

        // Generate ALL crossed KM splits when jumping > 1 KM in a single update (Bug #4 fix)
        val crossedSplits = MetricsUtils.computeCrossedSplits(
            lastSplitKm = lastSplitKm,
            lastSplitElapsedSec = lastSplitElapsedSec,
            newDistanceKm = newDistKm,
            currentElapsedSec = current.elapsedSec,
            completedAtMs = System.currentTimeMillis()
        )
        if (crossedSplits.isNotEmpty()) {
            newSplits.addAll(crossedSplits)
            val latest = crossedSplits.last()
            lastSplitKm = latest.km
            lastSplitElapsedSec = current.elapsedSec
            if (settings.voiceCoachEnabled) {
                announceKm(latest.km, latest.paceSecPerKm)
            }
        }

        val calories = MetricsUtils.estimateCalories(
            current.mode,
            current.elapsedSec,
            newDistKm,
            settings.weightKg
        )

        _state.value = current.copy(
            distanceKm = newDistKm,
            currentSpeedKmh = instKmh,
            maxSpeedKmh = newMaxSpeed,
            route = newRoute,
            splits = newSplits,
            calories = calories,
            gpsStatus = signal,
            gpsAccuracyM = acc
        )

        if (crossedSplits.isNotEmpty()) {
            persistDraftAsync()
        }
    }

    private fun announceKm(km: Int, paceSec: Long) {
        if (!ttsReady) return
        val locale = if (settings.language == "ar") Locale("ar", "SA") else Locale.US
        tts?.language = locale
        val mins = paceSec / 60
        val secs = paceSec % 60
        val text = if (settings.language == "ar") {
            "أكملت $km كيلومتر. الوتيرة $mins دقيقة و $secs ثانية لكل كيلومتر."
        } else {
            "Completed $km kilometers. Pace $mins minutes and $secs seconds per kilometer."
        }
        tts?.speak(text, TextToSpeech.QUEUE_FLUSH, null, "nova_km_$km")
    }

    private fun startTimerLoop() {
        timerJob?.cancel()
        timerJob = serviceScope.launch {
            while (isActive && _state.value.phase == SessionPhase.RUNNING && !isFinishing.get()) {
                delay(1000L)
                val cur = _state.value
                val nextElapsed = cur.elapsedSec + 1
                val lostSignal = lastFixTimeMs > 0L &&
                    System.currentTimeMillis() - lastFixTimeMs > 15_000L &&
                    cur.gpsStatus != GpsSignalStatus.DENIED
                val calories = MetricsUtils.estimateCalories(
                    cur.mode,
                    nextElapsed,
                    cur.distanceKm,
                    settings.weightKg
                )
                _state.value = cur.copy(
                    elapsedSec = nextElapsed,
                    calories = calories,
                    gpsStatus = if (lostSignal) GpsSignalStatus.LOST else cur.gpsStatus,
                    currentSpeedKmh = if (lostSignal) 0.0 else cur.currentSpeedKmh
                )
                updateNotification()
                if (nextElapsed % 5L == 0L) {
                    persistDraftAsync()
                }
            }
        }
    }

    /**
     * Serializes draft writes using draftMutex and sequence numbers so slower older writes
     * can never overwrite newer session snapshots (Bug #3 fix).
     */
    private fun persistDraftAsync() {
        if (isFinishing.get()) return
        val snap = _state.value
        val sid = sessionId ?: return
        val seq = draftSeq.incrementAndGet()
        val draft = ActiveSessionDraftEntity(
            sessionId = sid,
            mode = snap.mode.key,
            startedAt = startedAt,
            lastUpdatedAt = System.currentTimeMillis(),
            elapsedSec = snap.elapsedSec,
            distanceKm = snap.distanceKm,
            maxSpeedKmh = snap.maxSpeedKmh,
            steps = snap.steps,
            route = snap.route,
            splits = snap.splits,
            lastSplitKm = lastSplitKm,
            lastSplitElapsedSec = lastSplitElapsedSec,
            gpsRejectedPoints = snap.gpsRejectedPoints,
            accuracySum = accuracySum,
            accuracyCount = accuracyCount,
            isApproximateLocation = snap.isApproximateLocation
        )
        val app = application as NovaRunApplication
        serviceScope.launch(Dispatchers.IO) {
            draftMutex.withLock {
                if (isFinishing.get() || seq <= lastPersistedSeq.get()) return@withLock
                app.workoutRepository.saveDraftSession(draft)
                lastPersistedSeq.set(seq)
            }
        }
    }

    private fun acquireWakeLock() {
        if (wakeLock?.isHeld == true) return
        val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
        wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "NovaRun::TrackingWakeLock")
        wakeLock?.acquire(6 * 60 * 60 * 1000L)
    }

    private fun releaseWakeLock() {
        runCatching {
            if (wakeLock?.isHeld == true) wakeLock?.release()
        }
        wakeLock = null
    }

    override fun onDestroy() {
        timerJob?.cancel()
        fusedClient.removeLocationUpdates(locationCallback)
        sensorManager.unregisterListener(this)
        releaseWakeLock()
        tts?.stop()
        tts?.shutdown()
        serviceScope.cancel()
        super.onDestroy()
    }

    companion object {
        const val NOTIFICATION_ID = 1001
        const val ACTION_START = "com.novarun.app.action.START"
        const val ACTION_PAUSE = "com.novarun.app.action.PAUSE"
        const val ACTION_RESUME = "com.novarun.app.action.RESUME"
        const val ACTION_FINISH_SAVE = "com.novarun.app.action.FINISH_SAVE"
        const val ACTION_DISCARD = "com.novarun.app.action.DISCARD"
        const val ACTION_RESTORE_DRAFT = "com.novarun.app.action.RESTORE_DRAFT"
        const val EXTRA_MODE = "extra_mode"

        private val _state = MutableStateFlow(TrackingSnapshot())
        val state: StateFlow<TrackingSnapshot> = _state.asStateFlow()

        fun start(context: Context, mode: ActivityMode) {
            val intent = Intent(context, TrackingService::class.java).apply {
                action = ACTION_START
                putExtra(EXTRA_MODE, mode.key)
            }
            ContextCompat.startForegroundService(context, intent)
        }

        fun sendAction(context: Context, action: String) {
            val intent = Intent(context, TrackingService::class.java).apply { this.action = action }
            context.startService(intent)
        }
    }
}
