package com.novarun.app.ui.components

import android.content.Context
import android.graphics.Color as AndroidColor
import android.graphics.Paint
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import android.os.Handler
import android.os.Looper
import android.os.Message
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.MyLocation
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Remove
import androidx.compose.material.icons.filled.WifiOff
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.contentDescription as semanticsContentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.novarun.app.BuildConfig
import com.novarun.app.domain.GpsPoint
import org.osmdroid.config.Configuration
import org.osmdroid.tileprovider.MapTileProviderBase
import org.osmdroid.tileprovider.tilesource.TileSourceFactory
import org.osmdroid.util.BoundingBox
import org.osmdroid.util.GeoPoint
import org.osmdroid.views.CustomZoomButtonsController
import org.osmdroid.views.MapView
import org.osmdroid.views.overlay.Marker
import org.osmdroid.views.overlay.Polyline
import java.io.File

/**
 * Shared osmdroid initialization safe for Android 8–15 Scoped Storage.
 * - Loads SharedPreferences BEFORE setting values so osmdroid doesn't overwrite them.
 * - Uses a policy-compliant OpenStreetMap User-Agent (prevents HTTP 403/throttling).
 * - Stores tile cache in app-private storage (no broad storage permission required).
 */
object OsmMapConfig {
    private const val PREFS_NAME = "osmdroid_prefs"
    private const val MAX_CACHE_BYTES = 120L * 1024L * 1024L // 120 MB
    private const val TRIM_CACHE_BYTES = 100L * 1024L * 1024L // 100 MB

    @Volatile
    private var initialized = false

    fun ensureInitialized(context: Context) {
        if (initialized) return
        synchronized(this) {
            if (initialized) return
            val appCtx = context.applicationContext
            val config = Configuration.getInstance()
            val prefs = appCtx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            config.load(appCtx, prefs)

            val basePath = File(appCtx.filesDir, "osmdroid").apply { mkdirs() }
            val tileCache = File(appCtx.cacheDir, "osmdroid/tiles").apply { mkdirs() }
            config.osmdroidBasePath = basePath
            config.osmdroidTileCache = tileCache

            // Respect OpenStreetMap Tile Usage Policy: descriptive UA and max 2 concurrent threads.
            config.userAgentValue = "NovaRun/${BuildConfig.VERSION_NAME} (${appCtx.packageName}; Android)"
            config.tileDownloadThreads = 2.toShort()
            config.tileFileSystemThreads = 4.toShort()
            config.tileDownloadMaxQueueSize = 40.toShort()
            config.tileFileSystemCacheMaxBytes = MAX_CACHE_BYTES
            config.tileFileSystemCacheTrimBytes = TRIM_CACHE_BYTES

            initialized = true
        }
    }
}

private fun hasActiveInternet(context: Context): Boolean {
    val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
        ?: return false
    val network = cm.activeNetwork ?: return false
    val caps = cm.getNetworkCapabilities(network) ?: return false
    return caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
}

/**
 * Standard OpenStreetMap view via osmdroid (no API key required).
 * - Renders full roads, street names, and landmarks using TileSourceFactory.MAPNIK.
 * - Scales tiles to screen DPI (isTilesScaledToDpi = true) so roads and street labels stay legible.
 * - Uses app-private tile cache, real connectivity detection, tile error tracking, and retry.
 * - Tracks real GPS coordinates with zero hardcoded locations.
 * - Includes required "© OpenStreetMap contributors" attribution.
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
    val context = LocalContext.current

    // Ensure osmdroid config is ready even if restored directly into this screen.
    remember(context) {
        OsmMapConfig.ensureInitialized(context)
        true
    }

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

    val lifecycleOwner = LocalLifecycleOwner.current
    val lineColor = if (darkTheme) AndroidColor.parseColor("#B8FF00") else AndroidColor.parseColor("#4D7C0F")

    var isOnline by remember { mutableStateOf(hasActiveInternet(context)) }
    var failedTiles by remember { mutableIntStateOf(0) }
    var loadedTiles by remember { mutableIntStateOf(0) }
    var hasCenteredOnce by remember { mutableStateOf(false) }

    val mapView = remember(context) {
        MapView(context).apply {
            setTileSource(TileSourceFactory.MAPNIK)
            setMultiTouchControls(true)
            setUseDataConnection(true)
            // CRITICAL for modern high-DPI Android screens: keeps roads, street names, and icons legible.
            isTilesScaledToDpi = true
            minZoomLevel = 3.0
            maxZoomLevel = 19.0
            isHorizontalMapRepetitionEnabled = false
            isVerticalMapRepetitionEnabled = false
            setScrollableAreaLimitLatitude(
                MapView.getTileSystem().maxLatitude,
                MapView.getTileSystem().minLatitude,
                0
            )
            zoomController.setVisibility(CustomZoomButtonsController.Visibility.NEVER)
            setBackgroundColor(if (darkTheme) AndroidColor.parseColor("#18181B") else AndroidColor.parseColor("#E5E7EB"))
            controller.setZoom(16.0)
        }
    }

    val retryLoadTiles: () -> Unit = {
        OsmMapConfig.ensureInitialized(context)
        isOnline = hasActiveInternet(context)
        failedTiles = 0
        mapView.setUseDataConnection(true)
        mapView.tileProvider.clearTileCache()
        mapView.invalidate()
    }

    // Listen to tile download results without replacing MapView's internal invalidation handler.
    DisposableEffect(mapView) {
        val tileHandler = object : Handler(Looper.getMainLooper()) {
            override fun handleMessage(msg: Message) {
                when (msg.what) {
                    MapTileProviderBase.MAPTILE_SUCCESS_ID -> {
                        loadedTiles += 1
                        if (failedTiles > 0) failedTiles = 0
                        mapView.postInvalidate()
                    }
                    MapTileProviderBase.MAPTILE_FAIL_ID -> {
                        failedTiles += 1
                    }
                }
            }
        }
        mapView.tileProvider.tileRequestCompleteHandlers.add(tileHandler)
        onDispose {
            mapView.tileProvider.tileRequestCompleteHandlers.remove(tileHandler)
        }
    }

    // Auto-refresh tiles when internet connectivity returns.
    DisposableEffect(context, mapView) {
        val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
        val callback = object : ConnectivityManager.NetworkCallback() {
            override fun onAvailable(network: Network) {
                Handler(Looper.getMainLooper()).post {
                    val wasOffline = !isOnline
                    isOnline = true
                    mapView.setUseDataConnection(true)
                    if (wasOffline || failedTiles > 0) {
                        failedTiles = 0
                        mapView.invalidate()
                    }
                }
            }

            override fun onLost(network: Network) {
                Handler(Looper.getMainLooper()).post {
                    isOnline = hasActiveInternet(context)
                }
            }
        }
        runCatching {
            val request = NetworkRequest.Builder()
                .addCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
                .build()
            cm?.registerNetworkCallback(request, callback)
        }
        onDispose {
            runCatching { cm?.unregisterNetworkCallback(callback) }
        }
    }

    // Manage MapView lifecycle cleanly to prevent tile stalls and memory leaks.
    DisposableEffect(lifecycleOwner, mapView) {
        if (lifecycleOwner.lifecycle.currentState.isAtLeast(Lifecycle.State.RESUMED)) {
            mapView.onResume()
        }
        val observer = LifecycleEventObserver { _, event ->
            when (event) {
                Lifecycle.Event.ON_RESUME -> {
                    mapView.setUseDataConnection(true)
                    mapView.onResume()
                    mapView.invalidate()
                }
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

    Box(
        modifier = modifier
            .fillMaxWidth()
            .height(height)
            .clip(RoundedCornerShape(20.dp))
    ) {
        AndroidView(
            modifier = Modifier.fillMaxSize(),
            factory = { mapView },
            update = { mv ->
                if (lastRenderedKey == renderKey) return@AndroidView
                lastRenderedKey = renderKey

                mv.overlays.clear()
                val geoPoints = route.map { GeoPoint(it.lat, it.lng) }

                if (geoPoints.size >= 2) {
                    val polyline = Polyline().apply {
                        setPoints(geoPoints)
                        outlinePaint.color = lineColor
                        outlinePaint.strokeWidth = 11f
                        outlinePaint.strokeCap = Paint.Cap.ROUND
                        outlinePaint.strokeJoin = Paint.Join.ROUND
                        outlinePaint.isAntiAlias = true
                    }
                    mv.overlays.add(polyline)

                    val startMarker = Marker(mv).apply {
                        position = geoPoints.first()
                        title = if (isAr) "البداية" else "Start"
                        setAnchor(Marker.ANCHOR_CENTER, Marker.ANCHOR_CENTER)
                    }
                    mv.overlays.add(startMarker)
                }

                val currentMarker = Marker(mv).apply {
                    position = geoPoints.last()
                    title = if (showEndMarker) {
                        if (isAr) "النهاية" else "Finish"
                    } else {
                        if (isAr) "الموقع الحالي" else "Current Location"
                    }
                    setAnchor(Marker.ANCHOR_CENTER, Marker.ANCHOR_CENTER)
                }
                mv.overlays.add(currentMarker)

                if (showEndMarker && geoPoints.size >= 2) {
                    mv.post {
                        runCatching {
                            val box = BoundingBox.fromGeoPoints(geoPoints)
                            if (box.latNorth != box.latSouth || box.lonEast != box.lonWest) {
                                mv.zoomToBoundingBox(box, false, 72)
                                if (mv.zoomLevelDouble > 17.5) {
                                    mv.controller.setZoom(17.5)
                                }
                            } else {
                                mv.controller.setZoom(16.0)
                                mv.controller.setCenter(geoPoints.last())
                            }
                        }.onFailure {
                            mv.controller.setZoom(16.0)
                            mv.controller.setCenter(geoPoints.last())
                        }
                    }
                } else {
                    val latest = geoPoints.last()
                    if (!hasCenteredOnce) {
                        hasCenteredOnce = true
                        mv.controller.setZoom(16.0)
                        mv.controller.setCenter(latest)
                        mv.post {
                            mv.controller.setZoom(16.0)
                            mv.controller.setCenter(latest)
                        }
                    } else {
                        mv.controller.animateTo(latest)
                    }
                }
                mv.invalidate()
            }
        )

        // Compact map controls: Recenter, Zoom +, Zoom −, Reload Tiles
        Column(
            modifier = Modifier
                .align(Alignment.TopEnd)
                .padding(8.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            MapIconButton(
                onClick = {
                    val latest = route.lastOrNull() ?: return@MapIconButton
                    val pt = GeoPoint(latest.lat, latest.lng)
                    mapView.controller.setZoom(16.0)
                    mapView.controller.animateTo(pt)
                },
                contentDescription = if (isAr) "تمركز على موقعي" else "Center on location"
            ) {
                Icon(Icons.Filled.MyLocation, contentDescription = null, modifier = Modifier.size(18.dp))
            }
            MapIconButton(
                onClick = { mapView.controller.zoomIn() },
                contentDescription = if (isAr) "تكبير" else "Zoom in"
            ) {
                Icon(Icons.Filled.Add, contentDescription = null, modifier = Modifier.size(18.dp))
            }
            MapIconButton(
                onClick = { mapView.controller.zoomOut() },
                contentDescription = if (isAr) "تصغير" else "Zoom out"
            ) {
                Icon(Icons.Filled.Remove, contentDescription = null, modifier = Modifier.size(18.dp))
            }
            MapIconButton(
                onClick = retryLoadTiles,
                contentDescription = if (isAr) "إعادة تحميل الخريطة" else "Reload map"
            ) {
                Icon(Icons.Filled.Refresh, contentDescription = null, modifier = Modifier.size(18.dp))
            }
        }

        // Offline / tile-load error banner with Retry action
        val showTileError = !isOnline || (failedTiles >= 3 && loadedTiles == 0) || failedTiles >= 6
        if (showTileError) {
            Surface(
                modifier = Modifier
                    .align(Alignment.TopStart)
                    .padding(8.dp)
                    .widthIn(max = 230.dp),
                shape = RoundedCornerShape(12.dp),
                color = Color(0xE618181B)
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Icon(
                        imageVector = Icons.Filled.WifiOff,
                        contentDescription = null,
                        tint = Color(0xFFFBBF24),
                        modifier = Modifier.size(15.dp)
                    )
                    Text(
                        text = if (!isOnline) {
                            if (isAr) "لا يوجد إنترنت" else "Offline"
                        } else {
                            if (isAr) "تعذر تحميل الخريطة" else "Map load issue"
                        },
                        color = Color.White,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Medium,
                        modifier = Modifier.weight(1f, fill = false)
                    )
                    TextButton(
                        onClick = retryLoadTiles,
                        contentPadding = PaddingValues(horizontal = 6.dp, vertical = 0.dp),
                        modifier = Modifier.height(26.dp)
                    ) {
                        Text(
                            text = if (isAr) "إعادة" else "Retry",
                            color = Color(0xFFB8FF00),
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold
                        )
                    }
                }
            }
        }

        // Required OpenStreetMap attribution (always legible above map tiles)
        Text(
            text = "© OpenStreetMap contributors",
            fontSize = 9.sp,
            color = Color(0xFF18181B),
            modifier = Modifier
                .align(Alignment.BottomEnd)
                .padding(6.dp)
                .background(Color(0xD9FFFFFF), RoundedCornerShape(6.dp))
                .padding(horizontal = 6.dp, vertical = 2.dp)
        )
    }
}

@Composable
private fun MapIconButton(
    onClick: () -> Unit,
    contentDescription: String,
    content: @Composable () -> Unit
) {
    Surface(
        onClick = onClick,
        shape = CircleShape,
        color = Color(0xD918181B),
        contentColor = Color.White,
        shadowElevation = 2.dp,
        modifier = Modifier
            .size(34.dp)
            .semantics { semanticsContentDescription = contentDescription }
    ) {
        Box(contentAlignment = Alignment.Center) {
            content()
        }
    }
}
