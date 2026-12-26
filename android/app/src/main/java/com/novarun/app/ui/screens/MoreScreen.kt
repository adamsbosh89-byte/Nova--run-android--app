package com.novarun.app.ui.screens

import android.Manifest
import android.os.Build
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.novarun.app.data.db.ActivityEntity
import com.novarun.app.data.db.ChallengeEntity
import com.novarun.app.domain.MetricsUtils
import com.novarun.app.domain.UserSettings
import com.novarun.app.ui.permissions.PermissionManager
import com.novarun.app.ui.theme.NovaNeon
import com.novarun.app.ui.theme.NovaNeonDeep
import com.novarun.app.ui.theme.NovaObsidian

@Composable
fun MoreScreen(
    settings: UserSettings,
    challenges: List<ChallengeEntity>,
    activities: List<ActivityEntity>,
    onUpdateSettings: ((UserSettings) -> UserSettings) -> Unit,
    onCreateChallenge: (String, Double, String) -> Unit,
    onDeleteChallenge: (String) -> Unit
) {
    val isAr = settings.language == "ar"
    val context = LocalContext.current
    val accent = if (settings.darkTheme) NovaNeon else NovaNeonDeep

    var subTab by remember { mutableStateOf(0) } // 0 Challenges, 1 Profile & Settings
    var chTitle by remember { mutableStateOf("") }
    var chTarget by remember { mutableStateOf("15") }
    var showBgRationale by remember { mutableStateOf(false) }
    var weightText by remember(settings.weightKg) { mutableStateOf(settings.weightKg?.toString() ?: "") }
    var devTapCount by remember { mutableStateOf(0) }
    var showDevPinDialog by remember { mutableStateOf(false) }
    var devPinInput by remember { mutableStateOf("") }
    var devPinError by remember { mutableStateOf(false) }
    var devUnlocked by remember { mutableStateOf(false) }

    val permLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) {}
    val bgPermLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) {}

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            listOf(
                if (isAr) "التحديات" else "Challenges",
                if (isAr) "الإعدادات" else "Settings"
            ).forEachIndexed { idx, label ->
                Button(
                    onClick = { subTab = idx },
                    modifier = Modifier.weight(1f),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = if (subTab == idx) NovaNeon else MaterialTheme.colorScheme.surface,
                        contentColor = if (subTab == idx) NovaObsidian else MaterialTheme.colorScheme.onSurface
                    )
                ) { Text(label, fontWeight = FontWeight.Bold) }
            }
        }

        if (subTab == 0) {
            challenges.forEach { ch ->
                // Default 5/10/21/42 KM count cumulative saved activities; custom challenges count from creation date onward.
                val matching = activities.filter { act ->
                    (ch.mode == "all" || act.mode == ch.mode) &&
                        (ch.isDefault || act.startedAt >= ch.createdAt - 1000L)
                }
                val doneKm = matching.sumOf { it.distanceKm }
                val progress = if (ch.targetKm > 0.0) (doneKm / ch.targetKm).toFloat().coerceIn(0f, 1f) else 0f
                Surface(
                    shape = RoundedCornerShape(18.dp),
                    color = MaterialTheme.colorScheme.surface,
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(if (isAr) ch.titleAr else ch.titleEn, fontWeight = FontWeight.Bold)
                            if (!ch.isDefault) {
                                IconButton(onClick = { onDeleteChallenge(ch.id) }) {
                                    Icon(Icons.Filled.Delete, contentDescription = "Delete")
                                }
                            }
                        }
                        LinearProgressIndicator(
                            progress = { progress },
                            color = accent,
                            modifier = Modifier.fillMaxWidth()
                        )
                        Text(
                            "${MetricsUtils.formatKm(doneKm.coerceAtMost(ch.targetKm))} / ${ch.targetKm} km (${(progress * 100).toInt()}%) · ${matching.size}",
                            style = MaterialTheme.typography.labelSmall
                        )
                    }
                }
            }

            Surface(
                shape = RoundedCornerShape(18.dp),
                color = MaterialTheme.colorScheme.surface,
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(if (isAr) "إضافة تحدٍ جديد" else "Create Custom Challenge", fontWeight = FontWeight.Bold)
                    OutlinedTextField(
                        value = chTitle,
                        onValueChange = { chTitle = it },
                        label = { Text(if (isAr) "اسم التحدي" else "Title") },
                        modifier = Modifier.fillMaxWidth(),
                        singleLine = true
                    )
                    OutlinedTextField(
                        value = chTarget,
                        onValueChange = { chTarget = it },
                        label = { Text(if (isAr) "الهدف (كم)" else "Target (km)") },
                        modifier = Modifier.fillMaxWidth(),
                        singleLine = true
                    )
                    Button(
                        onClick = {
                            val target = chTarget.toDoubleOrNull() ?: 0.0
                            if (chTitle.isNotBlank() && target > 0.0) {
                                onCreateChallenge(chTitle, target, "all")
                                chTitle = ""
                            }
                        },
                        colors = ButtonDefaults.buttonColors(containerColor = NovaNeon, contentColor = NovaObsidian)
                    ) { Text(if (isAr) "إضافة" else "Add") }
                }
            }
        } else {
            // Language & Theme
            Surface(
                shape = RoundedCornerShape(18.dp),
                color = MaterialTheme.colorScheme.surface,
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Text(if (isAr) "التفضيلات" else "Preferences", style = MaterialTheme.typography.titleMedium)
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Text(if (isAr) "اللغة" else "Language")
                        Button(onClick = { onUpdateSettings { it.copy(language = if (isAr) "en" else "ar") } }) {
                            Text(if (isAr) "English (LTR)" else "العربية (RTL)")
                        }
                    }
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Text(if (isAr) "الوضع الليلي" else "Dark Mode")
                        Switch(
                            checked = settings.darkTheme,
                            onCheckedChange = { checked -> onUpdateSettings { it.copy(darkTheme = checked) } }
                        )
                    }
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
                        Text(if (isAr) "التنبيهات الصوتية كل كم" else "Voice Cue Every KM")
                        Switch(
                            checked = settings.voiceCoachEnabled,
                            onCheckedChange = { checked -> onUpdateSettings { it.copy(voiceCoachEnabled = checked) } }
                        )
                    }
                }
            }

            // Profile
            Surface(
                shape = RoundedCornerShape(18.dp),
                color = MaterialTheme.colorScheme.surface,
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(if (isAr) "الملف الشخصي" else "Profile", style = MaterialTheme.typography.titleMedium)
                    OutlinedTextField(
                        value = settings.profileName,
                        onValueChange = { v -> onUpdateSettings { it.copy(profileName = v) } },
                        label = { Text(if (isAr) "الاسم" else "Name") },
                        modifier = Modifier.fillMaxWidth(),
                        singleLine = true
                    )
                    OutlinedTextField(
                        value = weightText,
                        onValueChange = { v ->
                            val filtered = v.filter { it.isDigit() }.take(3)
                            weightText = filtered
                            val parsed = filtered.toIntOrNull()
                            if (filtered.isEmpty()) {
                                onUpdateSettings { it.copy(weightKg = null) }
                            } else if (parsed != null && parsed in 25..250) {
                                onUpdateSettings { it.copy(weightKg = parsed) }
                            }
                        },
                        label = { Text(if (isAr) "الوزن (كجم — لتحسين تقدير السعرات)" else "Weight (kg — optional est. calories)") },
                        modifier = Modifier.fillMaxWidth(),
                        singleLine = true
                    )
                }
            }

            // Permissions & Privacy (transparent purpose explanations, zero raw diagnostics)
            Surface(
                shape = RoundedCornerShape(18.dp),
                color = MaterialTheme.colorScheme.surface,
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
                modifier = Modifier.fillMaxWidth()
            ) {
                val onLabel = if (isAr) "مفعّل" else "Enabled"
                val offLabel = if (isAr) "غير مفعّل" else "Off"
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(if (isAr) "الأذونات والخصوصية" else "Permissions & Privacy", style = MaterialTheme.typography.titleMedium)

                    PermissionRow(
                        title = if (isAr) "الموقع (GPS)" else "Location (GPS)",
                        status = if (PermissionManager.hasFineLocation(context)) {
                            if (isAr) "مفعّل (دقيق)" else "Enabled (Precise)"
                        } else if (PermissionManager.hasCoarseLocation(context)) {
                            if (isAr) "مفعّل (تقريبي)" else "Enabled (Approximate)"
                        } else offLabel,
                        reason = if (isAr) "يُستخدم لحساب المسافة الفعلية ورسم مسار المشي والجري على الخريطة."
                        else "Used to calculate real distance and map your walk or run route."
                    )
                    HorizontalDivider(color = MaterialTheme.colorScheme.outline)
                    PermissionRow(
                        title = if (isAr) "مستشعر الحركة" else "Motion Sensor",
                        status = if (PermissionManager.hasActivityRecognition(context)) onLabel else offLabel,
                        reason = if (isAr) "يُستخدم لعد خطواتك تلقائياً أثناء التمرين."
                        else "Used to count your steps automatically during workouts."
                    )
                    HorizontalDivider(color = MaterialTheme.colorScheme.outline)
                    PermissionRow(
                        title = if (isAr) "الإشعارات" else "Notifications",
                        status = if (PermissionManager.hasNotifications(context)) onLabel else offLabel,
                        reason = if (isAr) "تُستخدم لإظهار تقدم التمرين وتنبيهات الكيلومتر والتحكم بالموسيقى."
                        else "Used to display workout progress, KM alerts, and music controls."
                    )
                    HorizontalDivider(color = MaterialTheme.colorScheme.outline)
                    PermissionRow(
                        title = if (isAr) "الموسيقى المحلية" else "Local Music",
                        status = if (isAr) "حسب اختيارك" else "Your files only",
                        reason = if (isAr) "تختار ملفاتك الصوتية مباشرة دون الوصول لبقية ملفات الهاتف."
                        else "You pick audio files directly without granting broad storage access."
                    )

                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Button(
                            onClick = { permLauncher.launch(PermissionManager.requiredForegroundTrackingPermissions()) },
                            colors = ButtonDefaults.buttonColors(containerColor = NovaNeon, contentColor = NovaObsidian)
                        ) { Text(if (isAr) "إدارة الأذونات" else "Allow Permissions") }
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q &&
                            PermissionManager.hasFineLocation(context) &&
                            !PermissionManager.hasBackgroundLocation(context)
                        ) {
                            OutlinedButton(onClick = { showBgRationale = true }) {
                                Text(if (isAr) "تتبع عند إغلاق الشاشة" else "Background GPS")
                            }
                        }
                    }
                }
            }

            // Discreet version footer (7 taps opens PIN-protected Developer Mode)
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .clickable {
                        val next = devTapCount + 1
                        if (next >= 7) {
                            devTapCount = 0
                            if (!devUnlocked) showDevPinDialog = true
                        } else {
                            devTapCount = next
                        }
                    }
                    .padding(vertical = 8.dp),
                contentAlignment = Alignment.Center
            ) {
                Text(
                    text = "NOVA RUN 1.0.0",
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }

            // Protected Developer Diagnostics (hidden from regular users)
            if (devUnlocked) {
                Surface(
                    shape = RoundedCornerShape(18.dp),
                    color = MaterialTheme.colorScheme.surfaceVariant,
                    border = BorderStroke(1.dp, accent),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text("Developer Diagnostics", fontWeight = FontWeight.Bold)
                            TextButton(onClick = { devUnlocked = false }) {
                                Text(if (isAr) "إغلاق" else "Close")
                            }
                        }
                        Text("Package: com.novarun.app (1.0.0 / code 1)", style = MaterialTheme.typography.labelSmall)
                        Text("SDK API: ${Build.VERSION.SDK_INT}", style = MaterialTheme.typography.labelSmall)
                        Text("ACCESS_FINE_LOCATION: ${PermissionManager.hasFineLocation(context)}", style = MaterialTheme.typography.labelSmall)
                        Text("ACCESS_COARSE_LOCATION: ${PermissionManager.hasCoarseLocation(context)}", style = MaterialTheme.typography.labelSmall)
                        Text("ACCESS_BACKGROUND_LOCATION: ${PermissionManager.hasBackgroundLocation(context)}", style = MaterialTheme.typography.labelSmall)
                        Text("ACTIVITY_RECOGNITION: ${PermissionManager.hasActivityRecognition(context)}", style = MaterialTheme.typography.labelSmall)
                        Text("POST_NOTIFICATIONS: ${PermissionManager.hasNotifications(context)}", style = MaterialTheme.typography.labelSmall)
                        Text("Saved Activities: ${activities.size}", style = MaterialTheme.typography.labelSmall)
                    }
                }
            }
        }
    }

    if (showDevPinDialog) {
        AlertDialog(
            onDismissRequest = {
                showDevPinDialog = false
                devPinInput = ""
                devPinError = false
            },
            title = { Text("Developer Access") },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = devPinInput,
                        onValueChange = {
                            devPinInput = it
                            devPinError = false
                        },
                        label = { Text("PIN") },
                        singleLine = true
                    )
                    if (devPinError) {
                        Text("Incorrect PIN", color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.labelSmall)
                    }
                }
            },
            confirmButton = {
                Button(onClick = {
                    if (devPinInput == "1000") {
                        devUnlocked = true
                        showDevPinDialog = false
                        devPinInput = ""
                        devPinError = false
                    } else {
                        devPinError = true
                    }
                }) { Text("Unlock") }
            },
            dismissButton = {
                TextButton(onClick = {
                    showDevPinDialog = false
                    devPinInput = ""
                    devPinError = false
                }) { Text(if (isAr) "إلغاء" else "Cancel") }
            }
        )
    }

    if (showBgRationale) {
        AlertDialog(
            onDismissRequest = { showBgRationale = false },
            title = { Text(if (isAr) "إذن الموقع في الخلفية" else "Background Location Permission") },
            text = {
                Text(
                    if (isAr) {
                        "لا يُطلب هذا الإذن إلا إذا رغبت في استمرار تتبع GPS عند إغلاق الشاشة تماماً أثناء المشي أو الجري. لا نشارك موقعك أبداً ويبقى محفوظاً محلياً على جهازك فقط."
                    } else {
                        "This optional permission is only needed if you want uninterrupted GPS tracking when starting or resuming workouts while the screen is locked. Location stays strictly local on your device."
                    }
                )
            },
            confirmButton = {
                Button(
                    onClick = {
                        showBgRationale = false
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                            bgPermLauncher.launch(Manifest.permission.ACCESS_BACKGROUND_LOCATION)
                        }
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = NovaNeon, contentColor = NovaObsidian)
                ) { Text(if (isAr) "متابعة" else "Continue") }
            },
            dismissButton = {
                TextButton(onClick = { showBgRationale = false }) {
                    Text(if (isAr) "إلغاء" else "Cancel")
                }
            }
        )
    }
}

@Composable
private fun PermissionRow(title: String, status: String, reason: String) {
    Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(title, fontWeight = FontWeight.SemiBold, style = MaterialTheme.typography.bodyMedium)
            Text(status, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
        }
        Text(reason, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
    }
}
