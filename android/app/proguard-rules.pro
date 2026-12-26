# Preserve generic signatures for Gson TypeToken (Room TypeConverters)
-keepattributes Signature
-keepattributes *Annotation*
-keepattributes InnerClasses,EnclosingMethod

# Room entities, DAOs, and TypeConverters
-keep class com.novarun.app.data.db.** { *; }
-keep class com.novarun.app.domain.** { *; }
-keep class * extends androidx.room.RoomDatabase
-keep @androidx.room.Entity class *

# Gson TypeToken subclasses
-keep class com.google.gson.reflect.TypeToken { *; }
-keep class * extends com.google.gson.reflect.TypeToken
-keepclassmembers,allowobfuscation class * {
    @com.google.gson.annotations.SerializedName <fields>;
}

# Media3 / ExoPlayer & osmdroid
-dontwarn org.osmdroid.**
-dontwarn javax.annotation.**
-dontwarn org.checkerframework.**
-keep class androidx.media3.session.** { *; }
-keep class androidx.media3.common.** { *; }
-keep class org.osmdroid.config.** { *; }
-keep class org.osmdroid.tileprovider.** { *; }
-keep class org.osmdroid.views.** { *; }
-keep class org.osmdroid.util.GeoPoint { *; }
-keep class com.google.android.gms.location.** { *; }
