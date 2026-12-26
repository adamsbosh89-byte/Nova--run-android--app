package com.novarun.app.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.novarun.app.data.db.ActivityEntity
import com.novarun.app.domain.MetricsUtils
import com.novarun.app.domain.UserSettings
import com.novarun.app.ui.components.OsmRouteMap
import com.novarun.app.ui.theme.NovaNeon
import com.novarun.app.ui.theme.NovaNeonDeep
import com.novarun.app.ui.theme.NovaObsidian
import java.util.Locale

@Composable
fun ActivityScreen(
    settings: UserSettings,
    activities: List<ActivityEntity>,
    onDeleteActivity: (String) -> Unit
) {
    val isAr = settings.language == "ar"
    val accent = if (settings.darkTheme) NovaNeon else NovaNeonDeep
    var subTab by remember { mutableStateOf(0) } // 0 History, 1 Records, 2 Stats
    var detail by remember { mutableStateOf<ActivityEntity?>(null) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            val labels = if (isAr) listOf("السجل", "الأرقام", "الإحصائيات") else listOf("History", "Records", "Stats")
            labels.forEachIndexed { idx, label ->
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

        when (subTab) {
            0 -> {
                if (activities.isEmpty()) {
                    Text(
                        if (isAr) "لا توجد أنشطة محفوظة بعد." else "No saved activities yet.",
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                } else {
                    LazyColumn(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        items(activities, key = { it.id }) { act ->
                            Surface(
                                shape = RoundedCornerShape(18.dp),
                                color = MaterialTheme.colorScheme.surface,
                                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clickable { detail = act }
                            ) {
                                Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                                    Text("${act.title} · ${act.mode.uppercase()}", fontWeight = FontWeight.Bold)
                                    Text(
                                        "${MetricsUtils.formatKm(act.distanceKm)} km · ${MetricsUtils.formatDuration(act.durationSec)} · ${MetricsUtils.formatSpeed(act.avgSpeedKmh)} km/h · ${act.steps} steps",
                                        style = MaterialTheme.typography.bodyMedium,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                            }
                        }
                    }
                }
            }
            1 -> {
                val longestWalk = activities.filter { it.mode == "walk" }.maxByOrNull { it.distanceKm }
                val longestRun = activities.filter { it.mode == "run" }.maxByOrNull { it.distanceKm }
                val longestDur = activities.maxByOrNull { it.durationSec }
                val fastestSplit = activities.flatMap { it.splits }.minByOrNull { it.paceSecPerKm }

                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    RecordTile(if (isAr) "أطول جري" else "Longest Run", longestRun?.let { "${MetricsUtils.formatKm(it.distanceKm)} km" } ?: "--")
                    RecordTile(if (isAr) "أطول مشي" else "Longest Walk", longestWalk?.let { "${MetricsUtils.formatKm(it.distanceKm)} km" } ?: "--")
                    RecordTile(if (isAr) "أسرع كيلومتر" else "Fastest KM", fastestSplit?.let { "${MetricsUtils.formatPace(it.paceSecPerKm)} /km" } ?: "--")
                    RecordTile(if (isAr) "أطول مدة" else "Longest Session", longestDur?.let { MetricsUtils.formatDuration(it.durationSec) } ?: "--")
                }
            }
            2 -> {
                val totalKm = activities.sumOf { it.distanceKm }
                val totalSteps = activities.sumOf { it.steps }
                val totalHours = activities.sumOf { it.durationSec } / 3600.0
                val recent = activities.take(7).reversed()

                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                        Box(Modifier.weight(1f)) { RecordTile(if (isAr) "إجمالي كم" else "Total KM", MetricsUtils.formatKm(totalKm)) }
                        Box(Modifier.weight(1f)) { RecordTile(if (isAr) "الخطوات" else "Steps", totalSteps.toString()) }
                    }
                    RecordTile(if (isAr) "ساعات النشاط" else "Active Hours", String.format(Locale.US, "%.1f h", totalHours))

                    if (recent.isNotEmpty()) {
                        Surface(
                            shape = RoundedCornerShape(18.dp),
                            color = MaterialTheme.colorScheme.surface,
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                                Text(if (isAr) "آخر الجلسات (كم)" else "Recent Sessions (km)", style = MaterialTheme.typography.titleMedium)
                                val maxKm = recent.maxOf { it.distanceKm }.coerceAtLeast(0.1)
                                Canvas(modifier = Modifier.fillMaxWidth().height(160.dp)) {
                                    val barW = size.width / (recent.size * 1.6f)
                                    recent.forEachIndexed { idx, act ->
                                        val h = ((act.distanceKm / maxKm) * size.height).toFloat()
                                        val x = idx * (barW * 1.6f) + barW * 0.25f
                                        drawRect(
                                            color = accent,
                                            topLeft = Offset(x, size.height - h),
                                            size = Size(barW, h)
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    detail?.let { act ->
        AlertDialog(
            onDismissRequest = { detail = null },
            title = { Text(act.title) },
            text = {
                Column(
                    modifier = Modifier.verticalScroll(rememberScrollState()),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    if (act.route.isNotEmpty()) {
                        OsmRouteMap(route = act.route, darkTheme = settings.darkTheme, isAr = isAr, showEndMarker = true, height = 190.dp)
                    }
                    Text("${MetricsUtils.formatKm(act.distanceKm)} km · ${MetricsUtils.formatDuration(act.durationSec)} · ${act.steps} steps")
                    Text("${act.calories} kcal · avg ${MetricsUtils.formatSpeed(act.avgSpeedKmh)} km/h")
                    HorizontalDivider(color = MaterialTheme.colorScheme.outline)
                    Text(
                        if (isAr) "مراحل الكيلومتر (KM Splits)" else "KM Splits",
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.Bold
                    )
                    if (act.splits.isEmpty()) {
                        Text(
                            if (isAr) "تظهر أزمنة كل كيلومتر بعد إتمام الكيلومتر الأول."
                            else "Split times appear after completing 1 KM.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    } else {
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                            Text(if (isAr) "كم" else "KM", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            Text(if (isAr) "الوقت" else "Time", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                            Text(if (isAr) "متوسط السرعة" else "Avg Speed", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                        }
                        act.splits.forEach { sp ->
                            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                                Text("KM ${sp.km}", fontWeight = FontWeight.Bold)
                                Text(MetricsUtils.formatDuration(sp.durationSec), color = accent, fontWeight = FontWeight.SemiBold)
                                Text("${MetricsUtils.formatSpeed(sp.avgSpeedKmh)} km/h")
                            }
                        }
                    }
                }
            },
            confirmButton = {
                TextButton(onClick = {
                    onDeleteActivity(act.id)
                    detail = null
                }) {
                    Icon(Icons.Filled.Delete, contentDescription = null)
                    Text(if (isAr) "حذف" else "Delete")
                }
            },
            dismissButton = {
                TextButton(onClick = { detail = null }) {
                    Text(if (isAr) "إغلاق" else "Close")
                }
            }
        )
    }
}

@Composable
private fun RecordTile(label: String, value: String) {
    Surface(
        shape = RoundedCornerShape(18.dp),
        color = MaterialTheme.colorScheme.surface,
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(modifier = Modifier.padding(14.dp)) {
            Text(label, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Spacer(Modifier.height(4.dp))
            Text(value, style = MaterialTheme.typography.headlineMedium)
        }
    }
}
