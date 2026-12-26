package com.novarun.app.ui.components

import android.graphics.Color as AndroidColor
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.MyLocation
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.novarun.app.domain.GpsPoint
import org.osmdroid.tileprovider.tilesource.TileSourceFactory
import org.osmdroid.util.BoundingBox
import org.osmdroid.util.GeoPoint
import org.osmdroid.views.MapView
import org.osmdroid.views.overlay.Marker
import org.osmdroid.views.overlay.Polyline

/**
 * Real interactive OpenStreetMap view via osmdroid (no API key needed).
 * - Zero hardcoded coordinates: displays an honest waiting state until real GPS arrives.
 * - Full LifecycleEventObserver (onResume / onPause / onDetach) to prevent memory/tile leaks.
 * - Only redraws overlays when route length, latest timestamp, theme, or end-marker mode changes.
 */
@Composable
fun OsmRouteMap(
    route: List<GpsPoint>,
    darkTheme: Boolean,
    isAr: Boolean = true,
    showEndMarker: Boolean = false,
    height: Dp = 280.dp,
    modifier: Modifier = Modifier
) {
    if (route.isEmpty()) {
        Surface(
            modifier = modifier
                .fillMaxWidth()
                .height(height),
            shape = RoundedCornerShape(20.dp),
            color = MaterialTheme.colorScheme.surface,
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outline)
        ) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(20.dp),
                verticalArrangement = Arrangement.Center,
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Icon(
                    imageVector = Icons.Filled.MyLocation,
                    contentDescription = null,
                    tint = MaterialTheme.colorScheme.onSurfaceVariant,
                    modifier = Modifier.size(30.dp)
                )
                Spacer(Modifier.height(10.dp))
                Text(
                    text = if (isAr) {
                        "بانتظار أول إشارة GPS حقيقية لرسم المسار..."
                    } else {
                        "Waiting for first real GPS fix to render your route..."
                    },
                    style = MaterialTheme.typography.bodyMedium,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }
        return
    }

    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val lineColor = if (darkTheme) AndroidColor.parseColor("#B8FF00") else AndroidColor.parseColor("#4D7C0F")

    val mapView = remember(context) {
        MapView(context).apply {
            setTileSource(TileSourceFactory.MAPNIK)
            setMultiTouchControls(true)
            controller.setZoom(16.0)
        }
    }

    DisposableEffect(lifecycleOwner, mapView) {
        val observer = LifecycleEventObserver { _, event ->
            when (event) {
                Lifecycle.Event.ON_RESUME -> mapView.onResume()
                Lifecycle.Event.ON_PAUSE -> mapView.onPause()
                else -> Unit
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose {
            lifecycleOwner.lifecycle.removeObserver(observer)
            mapView.onPause()
            mapView.onDetach()
        }
    }

    val renderKey = remember(route.size, route.lastOrNull()?.timestamp, darkTheme, showEndMarker) {
        Triple(route.size, route.lastOrNull()?.timestamp ?: 0L, "$darkTheme:$showEndMarker")
    }
    var lastRenderedKey by remember { mutableStateOf<Triple<Int, Long, String>?>(null) }

    AndroidView(
        modifier = modifier
            .fillMaxWidth()
            .height(height)
            .clip(RoundedCornerShape(20.dp)),
        factory = { mapView },
        update = { mv ->
            if (lastRenderedKey == renderKey) return@AndroidView
            lastRenderedKey = renderKey

            mv.overlays.clear()
            val geoPoints = route.map { GeoPoint(it.lat, it.lng) }
            val polyline = Polyline().apply {
                setPoints(geoPoints)
                outlinePaint.color = lineColor
                outlinePaint.strokeWidth = 10f
            }
            mv.overlays.add(polyline)

            val startMarker = Marker(mv).apply {
                position = geoPoints.first()
                title = if (isAr) "البداية" else "Start"
                setAnchor(Marker.ANCHOR_CENTER, Marker.ANCHOR_CENTER)
            }
            mv.overlays.add(startMarker)

            val endMarker = Marker(mv).apply {
                position = geoPoints.last()
                title = if (showEndMarker) {
                    if (isAr) "النهاية" else "Finish"
                } else {
                    if (isAr) "الموقع الحالي" else "Current"
                }
                setAnchor(Marker.ANCHOR_CENTER, Marker.ANCHOR_CENTER)
            }
            mv.overlays.add(endMarker)

            if (showEndMarker && geoPoints.size >= 2) {
                mv.post {
                    runCatching {
                        val box = BoundingBox.fromGeoPoints(geoPoints)
                        if (box.latNorth != box.latSouth || box.lonEast != box.lonWest) {
                            mv.zoomToBoundingBox(box, true, 64)
                        } else {
                            mv.controller.setCenter(geoPoints.last())
                            mv.controller.setZoom(16.0)
                        }
                    }.onFailure {
                        mv.controller.setCenter(geoPoints.last())
                    }
                }
            } else {
                mv.controller.animateTo(geoPoints.last())
                if (mv.zoomLevelDouble < 15.0) {
                    mv.controller.setZoom(16.0)
                }
            }
            mv.invalidate()
        }
    )
}
