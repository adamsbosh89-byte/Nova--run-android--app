package com.novarun.app.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.unit.LayoutDirection

private val DarkColors = darkColorScheme(
    primary = NovaNeon,
    onPrimary = NovaObsidian,
    background = NovaObsidian,
    onBackground = NovaTextDark,
    surface = NovaSurfaceDark,
    onSurface = NovaTextDark,
    surfaceVariant = NovaElevatedDark,
    onSurfaceVariant = NovaMutedDark,
    outline = NovaBorderDark,
    error = NovaDanger
)

private val LightColors = lightColorScheme(
    primary = NovaNeon,
    onPrimary = NovaObsidian,
    secondary = NovaNeonDeep,
    background = NovaCanvasLight,
    onBackground = NovaTextLight,
    surface = NovaSurfaceLight,
    onSurface = NovaTextLight,
    surfaceVariant = NovaCanvasLight,
    onSurfaceVariant = NovaMutedLight,
    outline = NovaBorderLight,
    error = NovaDanger
)

@Composable
fun NovaRunTheme(
    darkTheme: Boolean,
    isRtl: Boolean,
    content: @Composable () -> Unit
) {
    val direction = if (isRtl) LayoutDirection.Rtl else LayoutDirection.Ltr
    CompositionLocalProvider(LocalLayoutDirection provides direction) {
        MaterialTheme(
            colorScheme = if (darkTheme) DarkColors else LightColors,
            typography = NovaTypography,
            content = content
        )
    }
}
