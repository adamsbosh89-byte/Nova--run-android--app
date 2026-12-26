package com.novarun.app.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.DirectionsRun
import androidx.compose.material.icons.automirrored.filled.DirectionsWalk
import androidx.compose.material.icons.filled.EmojiEvents
import androidx.compose.material.icons.filled.LocalFireDepartment
import androidx.compose.material.icons.filled.Timer
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.novarun.app.data.db.ActiveSessionDraftEntity
import com.novarun.app.data.db.ActivityEntity
import com.novarun.app.domain.ActivityMode
import com.novarun.app.domain.MetricsUtils
import com.novarun.app.domain.UserSettings
import com.novarun.app.ui.components.StatRing
import com.novarun.app.ui.theme.NovaNeon
import com.novarun.app.ui.theme.NovaNeonDeep
import com.novarun.app.ui.theme.NovaObsidian
import java.util.Calendar

private fun isSameDay(a: Long, b: Long): Boolean {
    val ca = Calendar.getInstance().apply { timeInMillis = a }
    val cb = Calendar.getInstance().apply { timeInMillis = b }
    return ca.get(Calendar.YEAR) == cb.get(Calendar.YEAR) &&
        ca.get(Calendar.DAY_OF_YEAR) == cb.get(Calendar.DAY_OF_YEAR)
}

@Composable
fun HomeScreen(
    settings: UserSettings,
    activities: List<ActivityEntity>,
    draft: ActiveSessionDraftEntity?,
    onStartMode: (ActivityMode) -> Unit,
    onOpenActivity: (ActivityEntity) -> Unit,
    onRestoreDraft: () -> Unit,
    onDiscardDraft: () -> Unit
) {
    val isAr = settings.language == "ar"
    val accent = if (settings.darkTheme) NovaNeon else NovaNeonDeep
    val now = System.currentTimeMillis()
    val today = activities.filter { isSameDay(it.startedAt, now) }
    val todayKm = today.sumOf { it.distanceKm }
    val todaySteps = today.sumOf { it.steps }
    val todaySec = today.sumOf { it.durationSec }
    val todayKcal = today.sumOf { it.calories }
    val lastActivity = activities.firstOrNull()
    val bestDist = activities.maxByOrNull { it.distanceKm }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        if (draft != null) {
            Surface(
                shape = RoundedCornerShape(20.dp),
                color = MaterialTheme.colorScheme.surfaceVariant,
                border = BorderStroke(1.dp, accent)
            ) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        text = if (isAr) "لديك جلسة سابقة محفوظة" else "Previous session available",
                        style = MaterialTheme.typography.titleMedium
                    )
                    Text(
                        text = "${MetricsUtils.formatKm(draft.distanceKm)} km · ${MetricsUtils.formatDuration(draft.elapsedSec)} · ${draft.steps}",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Button(
                            onClick = onRestoreDraft,
                            colors = ButtonDefaults.buttonColors(containerColor = NovaNeon, contentColor = NovaObsidian)
                        ) { Text(if (isAr) "استعادة" else "Restore") }
                        OutlinedButton(onClick = onDiscardDraft) {
                            Text(if (isAr) "تجاهل" else "Discard")
                        }
                    }
                }
            }
        }

        // Launch Hero Title
        Surface(
            shape = RoundedCornerShape(24.dp),
            color = MaterialTheme.colorScheme.surface,
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(modifier = Modifier.padding(20.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(
                    text = if (isAr) "تتبع GPS مباشر" else "Live GPS Tracking",
                    style = MaterialTheme.typography.labelSmall,
                    color = accent
                )
                Text(
                    text = if (isAr) {
                        if (settings.profileName.isNotBlank()) "جاهز للانطلاق، ${settings.profileName}" else "جاهز للانطلاق"
                    } else {
                        if (settings.profileName.isNotBlank()) "Ready to Move, ${settings.profileName}" else "Ready to Move"
                    },
                    style = MaterialTheme.typography.headlineMedium
                )
                Text(
                    text = if (isAr) "المشي والجري والخرائط ومشغل الموسيقى المحلي في تطبيق رياضي واحد."
                    else "Walk, Run, live maps, and local music in one clean fitness app.",
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }

        // Primary WALK / RUN Buttons
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            Surface(
                shape = RoundedCornerShape(22.dp),
                color = NovaNeon,
                modifier = Modifier
                    .weight(1f)
                    .height(108.dp)
                    .clickable { onStartMode(ActivityMode.RUN) }
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(16.dp),
                    verticalArrangement = Arrangement.SpaceBetween
                ) {
                    Icon(
                        imageVector = Icons.AutoMirrored.Filled.DirectionsRun,
                        contentDescription = "RUN",
                        tint = NovaObsidian,
                        modifier = Modifier.size(28.dp)
                    )
                    Text(
                        text = if (isAr) "جري RUN" else "RUN",
                        style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.ExtraBold),
                        color = NovaObsidian
                    )
                }
            }

            Surface(
                shape = RoundedCornerShape(22.dp),
                color = MaterialTheme.colorScheme.surface,
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
                modifier = Modifier
                    .weight(1f)
                    .height(108.dp)
                    .clickable { onStartMode(ActivityMode.WALK) }
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(16.dp),
                    verticalArrangement = Arrangement.SpaceBetween
                ) {
                    Icon(
                        imageVector = Icons.AutoMirrored.Filled.DirectionsWalk,
                        contentDescription = "WALK",
                        tint = accent,
                        modifier = Modifier.size(28.dp)
                    )
                    Text(
                        text = if (isAr) "مشي WALK" else "WALK",
                        style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.ExtraBold)
                    )
                }
            }
        }

        // Today Summary Grid
        Text(
            text = if (isAr) "نشاط اليوم" else "Today",
            style = MaterialTheme.typography.titleMedium
        )
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            SummaryCard(
                modifier = Modifier.weight(1f),
                label = if (isAr) "المسافة (كم)" else "Distance (km)",
                value = "${MetricsUtils.formatKm(todayKm)} km",
                trailing = {
                    val distProgress = if (settings.dailyDistanceGoalKm > 0f && todayKm.isFinite()) {
                        (todayKm / settings.dailyDistanceGoalKm).toFloat()
                    } else 0f
                    StatRing(
                        progress = distProgress,
                        color = accent,
                        trackColor = MaterialTheme.colorScheme.outline
                    )
                }
            )
            SummaryCard(
                modifier = Modifier.weight(1f),
                label = if (isAr) "الخطوات" else "Steps",
                value = todaySteps.toString(),
                trailing = {
                    StatRing(
                        progress = todaySteps.toFloat() / settings.dailyStepGoal.coerceAtLeast(1),
                        color = accent,
                        trackColor = MaterialTheme.colorScheme.outline
                    )
                }
            )
        }
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(12.dp)) {
            SummaryCard(
                modifier = Modifier.weight(1f),
                label = if (isAr) "المدة" else "Duration",
                value = MetricsUtils.formatDuration(todaySec),
                trailing = { Icon(Icons.Filled.Timer, contentDescription = null, tint = MaterialTheme.colorScheme.onSurfaceVariant) }
            )
            SummaryCard(
                modifier = Modifier.weight(1f),
                label = if (isAr) "السعرات التقديرية" else "Est. Calories",
                value = "$todayKcal kcal",
                trailing = { Icon(Icons.Filled.LocalFireDepartment, contentDescription = null, tint = MaterialTheme.colorScheme.onSurfaceVariant) }
            )
        }

        // Last Activity
        Surface(
            shape = RoundedCornerShape(20.dp),
            color = MaterialTheme.colorScheme.surface,
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
            modifier = Modifier
                .fillMaxWidth()
                .clickable(enabled = lastActivity != null) {
                    lastActivity?.let(onOpenActivity)
                }
        ) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(
                    text = if (isAr) "آخر نشاط" else "Last Activity",
                    style = MaterialTheme.typography.titleMedium
                )
                if (lastActivity == null) {
                    Text(
                        text = if (isAr) "لا توجد أنشطة محفوظة بعد." else "No saved activities yet.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                } else {
                    Text(
                        text = "${lastActivity.title} · ${MetricsUtils.formatKm(lastActivity.distanceKm)} km · ${MetricsUtils.formatDuration(lastActivity.durationSec)}",
                        style = MaterialTheme.typography.bodyMedium
                    )
                }
            }
        }

        // Best Record
        Surface(
            shape = RoundedCornerShape(20.dp),
            color = MaterialTheme.colorScheme.surface,
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
            modifier = Modifier.fillMaxWidth()
        ) {
            Row(
                modifier = Modifier.padding(16.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Icon(Icons.Filled.EmojiEvents, contentDescription = null, tint = accent)
                Column {
                    Text(
                        text = if (isAr) "أفضل رقم قياسي" else "Best Record",
                        style = MaterialTheme.typography.titleMedium
                    )
                    Text(
                        text = if (bestDist != null) "${MetricsUtils.formatKm(bestDist.distanceKm)} km"
                        else if (isAr) "لم يُسجل بعد" else "Not set yet",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }
        }
    }
}

@Composable
private fun SummaryCard(
    label: String,
    value: String,
    trailing: @Composable () -> Unit,
    modifier: Modifier = Modifier
) {
    Surface(
        shape = RoundedCornerShape(20.dp),
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
        modifier = modifier
    ) {
        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(label, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                trailing()
            }
            Text(value, style = MaterialTheme.typography.headlineMedium)
        }
    }
}
