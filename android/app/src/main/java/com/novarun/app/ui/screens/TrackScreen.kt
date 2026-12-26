package com.novarun.app.ui.screens

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Pause
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Stop
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.novarun.app.domain.*
import com.novarun.app.ui.components.OsmRouteMap
import com.novarun.app.ui.permissions.PermissionManager
import com.novarun.app.ui.theme.NovaNeon
import com.novarun.app.ui.theme.NovaNeonDeep
import com.novarun.app.ui.theme.NovaObsidian

@Composable
fun TrackScreen(
    settings: UserSettings,
    state: TrackingSnapshot,
    selectedMode: ActivityMode,
    onModeChange: (ActivityMode) -> Unit,
    onStart: (ActivityMode) -> Unit,
    onPause: () -> Unit,
    onResume: () -> Unit,
    onFinishSave: () -> Unit,
    onDiscard: () -> Unit
) {
    val isAr = settings.language == "ar"
    val context = LocalContext.current
    val accent = if (settings.darkTheme) NovaNeon else NovaNeonDeep
    var confirmFinish by remember { mutableStateOf(false) }
    var locationDeniedMsg by remember { mutableStateOf(false) }

    // Proceed even if ACTIVITY_RECOGNITION or POST_NOTIFICATIONS is denied,
    // but require fine or coarse location before starting location ForegroundService.
    val permissionLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) {
        if (PermissionManager.hasAnyLocation(context)) {
            locationDeniedMsg = false
            onStart(selectedMode)
        } else {
            locationDeniedMsg = true
        }
    }

    val activeMode = if (state.phase == SessionPhase.IDLE) selectedMode else state.mode

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        // Mode switcher
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            listOf(ActivityMode.WALK, ActivityMode.RUN).forEach { mode ->
                val active = activeMode == mode
                Button(
                    onClick = { onModeChange(mode) },
                    enabled = state.phase == SessionPhase.IDLE && !state.isSaving,
                    modifier = Modifier
                        .weight(1f)
                        .height(46.dp),
                    shape = RoundedCornerShape(14.dp),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = if (active) NovaNeon else MaterialTheme.colorScheme.surface,
                        contentColor = if (active) NovaObsidian else MaterialTheme.colorScheme.onSurface
                    )
                ) {
                    Text(
                        text = if (mode == ActivityMode.RUN) {
                            if (isAr) "جري RUN" else "RUN"
                        } else {
                            if (isAr) "مشي WALK" else "WALK"
                        },
                        fontWeight = FontWeight.Bold
                    )
                }
            }
        }

        // User-friendly GPS + Step Sensor Status (no raw enum or debug codes)
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            val gpsLabel = when (state.gpsStatus) {
                GpsSignalStatus.IDLE -> if (isAr) "جاهز" else "Ready"
                GpsSignalStatus.SEARCHING -> if (isAr) "جاري البحث عن الإشارة..." else "Finding signal..."
                GpsSignalStatus.GOOD -> if (isAr) "ممتازة" else "Good"
                GpsSignalStatus.FAIR -> if (isAr) "مقبولة" else "Fair"
                GpsSignalStatus.WEAK -> if (isAr) "ضعيفة" else "Weak"
                GpsSignalStatus.LOST -> if (isAr) "انقطعت الإشارة" else "Signal lost"
                GpsSignalStatus.DENIED -> if (isAr) "إذن الموقع غير مفعّل" else "Location off"
                GpsSignalStatus.UNAVAILABLE -> if (isAr) "غير متاح" else "Unavailable"
            }
            Text(
                text = "GPS: $gpsLabel${state.gpsAccuracyM?.let { " (±${it.toInt()}m)" } ?: ""}",
                style = MaterialTheme.typography.labelSmall,
                color = accent
            )
            val stepLabel = when (state.stepStatus) {
                StepSensorStatus.IDLE -> if (isAr) "الخطوات: جاهز" else "Steps: Ready"
                StepSensorStatus.ACTIVE_COUNTER, StepSensorStatus.ACTIVE_DETECTOR ->
                    if (isAr) "الخطوات: نشط" else "Steps: Active"
                StepSensorStatus.PERMISSION_REQUIRED ->
                    if (isAr) "الخطوات: يحتاج إذن الحركة" else "Steps: Motion needed"
                StepSensorStatus.DENIED, StepSensorStatus.UNAVAILABLE ->
                    if (isAr) "الخطوات: غير متاحة" else "Steps: Unavailable"
            }
            Text(
                text = stepLabel,
                style = MaterialTheme.typography.labelSmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
        }

        if (locationDeniedMsg && !PermissionManager.hasAnyLocation(context)) {
            Surface(
                shape = RoundedCornerShape(14.dp),
                color = MaterialTheme.colorScheme.errorContainer,
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(
                    text = if (isAr) {
                        "نحتاج إذن الموقع (دقيق أو تقريبي) لحساب المسافة ورسم المسار الفعلي على الخريطة."
                    } else {
                        "Location access (precise or approximate) is needed to measure distance and map your route."
                    },
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onErrorContainer,
                    modifier = Modifier.padding(10.dp)
                )
            }
        }

        // Honest notice when only approximate (coarse) location is granted
        if (state.isApproximateLocation) {
            Surface(
                shape = RoundedCornerShape(14.dp),
                color = MaterialTheme.colorScheme.surfaceVariant,
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(
                    text = if (isAr) {
                        "تم تفعيل الموقع التقريبي فقط — قد تنخفض دقة حساب المسافة والمسار مقارنة بالموقع الدقيق."
                    } else {
                        "Approximate location active — distance and route accuracy may be reduced compared to precise GPS."
                    },
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.padding(10.dp)
                )
            }
        }

        // Live osmdroid Map (zero hardcoded coordinates)
        OsmRouteMap(
            route = state.route,
            darkTheme = settings.darkTheme,
            isAr = isAr,
            height = 250.dp
        )

        // Telemetry Card
        Surface(
            shape = RoundedCornerShape(24.dp),
            color = MaterialTheme.colorScheme.surface,
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(modifier = Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Column {
                        Text(if (isAr) "المسافة (كم)" else "Distance (km)", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        Text(MetricsUtils.formatKm(state.distanceKm), style = MaterialTheme.typography.displayLarge)
                    }
                    Column(horizontalAlignment = Alignment.End) {
                        Text(if (isAr) "الوقت" else "Time", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        Text(MetricsUtils.formatDuration(state.elapsedSec), style = MaterialTheme.typography.headlineMedium, color = accent)
                    }
                }

                HorizontalDivider(color = MaterialTheme.colorScheme.outline)

                val stepsDisplay = if (
                    state.phase != SessionPhase.IDLE &&
                    (state.stepStatus == StepSensorStatus.DENIED || state.stepStatus == StepSensorStatus.UNAVAILABLE) &&
                    state.steps == 0
                ) {
                    "--"
                } else {
                    state.steps.toString()
                }

                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    MetricItem(if (isAr) "الوتيرة / كم" else "Pace / km", MetricsUtils.formatPace(state.avgPaceSecPerKm))
                    MetricItem(if (isAr) "السرعة (كم/س)" else "Speed (km/h)", MetricsUtils.formatSpeed(state.currentSpeedKmh))
                    MetricItem(if (isAr) "الخطوات" else "Steps", stepsDisplay)
                    MetricItem(if (isAr) "سعرات تقديرية" else "Est. kcal", "${state.calories}")
                }

                if (activeMode == ActivityMode.RUN) {
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        MetricItem(if (isAr) "أفضل وتيرة" else "Best Pace", MetricsUtils.formatPace(state.bestPaceSecPerKm))
                        MetricItem(if (isAr) "متوسط السرعة" else "Avg Speed", "${MetricsUtils.formatSpeed(state.avgSpeedKmh)} km/h")
                    }
                }

                // Primary Controls
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    when (state.phase) {
                        SessionPhase.IDLE -> {
                            Button(
                                onClick = {
                                    // Do NOT block tracking when ACTIVITY_RECOGNITION or POST_NOTIFICATIONS is denied
                                    if (PermissionManager.hasAnyLocation(context)) {
                                        onStart(selectedMode)
                                    } else {
                                        permissionLauncher.launch(
                                            PermissionManager.requiredForegroundTrackingPermissions()
                                        )
                                    }
                                },
                                enabled = !state.isSaving,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(54.dp),
                                shape = RoundedCornerShape(16.dp),
                                colors = ButtonDefaults.buttonColors(containerColor = NovaNeon, contentColor = NovaObsidian)
                            ) {
                                Icon(Icons.Filled.PlayArrow, contentDescription = null)
                                Spacer(Modifier.width(6.dp))
                                Text(if (isAr) "ابدأ التتبع" else "Start Tracking", fontWeight = FontWeight.ExtraBold)
                            }
                        }
                        SessionPhase.RUNNING -> {
                            Button(
                                onClick = onPause,
                                enabled = !state.isSaving,
                                modifier = Modifier
                                    .weight(1f)
                                    .height(54.dp),
                                shape = RoundedCornerShape(16.dp)
                            ) {
                                Icon(Icons.Filled.Pause, contentDescription = null)
                                Spacer(Modifier.width(6.dp))
                                Text(if (isAr) "إيقاف مؤقت" else "Pause")
                            }
                            OutlinedButton(
                                onClick = {
                                    onPause()
                                    confirmFinish = true
                                },
                                enabled = !state.isSaving,
                                modifier = Modifier.height(54.dp),
                                shape = RoundedCornerShape(16.dp)
                            ) {
                                Icon(Icons.Filled.Stop, contentDescription = null)
                                Text(if (isAr) "إنهاء" else "Finish")
                            }
                        }
                        SessionPhase.PAUSED -> {
                            Button(
                                onClick = onResume,
                                enabled = !state.isSaving,
                                modifier = Modifier
                                    .weight(1f)
                                    .height(54.dp),
                                shape = RoundedCornerShape(16.dp),
                                colors = ButtonDefaults.buttonColors(containerColor = NovaNeon, contentColor = NovaObsidian)
                            ) {
                                Icon(Icons.Filled.PlayArrow, contentDescription = null)
                                Spacer(Modifier.width(6.dp))
                                Text(if (isAr) "متابعة" else "Resume", fontWeight = FontWeight.ExtraBold)
                            }
                            Button(
                                onClick = { confirmFinish = true },
                                enabled = !state.isSaving,
                                modifier = Modifier.height(54.dp),
                                shape = RoundedCornerShape(16.dp),
                                colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.error)
                            ) {
                                Icon(Icons.Filled.Stop, contentDescription = null)
                                Text(if (isAr) "إنهاء" else "Finish")
                            }
                        }
                    }
                }
            }
        }

        // KM Splits
        Surface(
            shape = RoundedCornerShape(20.dp),
            color = MaterialTheme.colorScheme.surface,
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(if (isAr) "مراحل الكيلومتر (KM Splits)" else "KM Splits", style = MaterialTheme.typography.titleMedium)
                if (state.splits.isEmpty()) {
                    Text(
                        if (isAr) "تظهر أزمنة كل كيلومتر بعد إتمام الكيلومتر الأول."
                        else "Split times appear automatically after completing 1 KM.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                } else {
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text(if (isAr) "كم" else "KM", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        Text(if (isAr) "الوقت" else "Time", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        Text(if (isAr) "متوسط السرعة" else "Avg Speed", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    state.splits.forEach { sp ->
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text("KM ${sp.km}", fontWeight = FontWeight.Bold)
                            Text(MetricsUtils.formatDuration(sp.durationSec), color = accent, fontWeight = FontWeight.SemiBold)
                            Text("${MetricsUtils.formatSpeed(sp.avgSpeedKmh)} km/h")
                        }
                    }
                }
            }
        }
    }

    if (confirmFinish) {
        AlertDialog(
            onDismissRequest = { confirmFinish = false },
            title = { Text(if (isAr) "تأكيد إنهاء النشاط؟" else "Finish this session?") },
            text = {
                Text(
                    if (isAr) "سيتم حفظ المسافة والمسار والخطوات في سجل النشاط."
                    else "Your route, distance, steps, and splits will be saved to History."
                )
            },
            confirmButton = {
                Button(
                    onClick = {
                        confirmFinish = false
                        onFinishSave()
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = NovaNeon, contentColor = NovaObsidian)
                ) { Text(if (isAr) "حفظ النشاط" else "Save") }
            },
            dismissButton = {
                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    TextButton(onClick = {
                        confirmFinish = false
                        onDiscard()
                    }) { Text(if (isAr) "حذف" else "Discard") }
                    TextButton(onClick = {
                        confirmFinish = false
                        onResume()
                    }) { Text(if (isAr) "متابعة" else "Resume") }
                }
            }
        )
    }
}

@Composable
private fun MetricItem(label: String, value: String) {
    Column {
        Text(label, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        Text(value, style = MaterialTheme.typography.titleMedium)
    }
}
