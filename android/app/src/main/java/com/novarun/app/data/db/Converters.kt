package com.novarun.app.data.db

import androidx.room.TypeConverter
import com.google.gson.Gson
import com.google.gson.reflect.TypeToken
import com.novarun.app.domain.GpsPoint
import com.novarun.app.domain.KmSplit

class NovaConverters {
    private val gson = Gson()

    @TypeConverter
    fun fromGpsPoints(points: List<GpsPoint>): String = gson.toJson(points)

    @TypeConverter
    fun toGpsPoints(raw: String): List<GpsPoint> {
        if (raw.isBlank()) return emptyList()
        val type = object : TypeToken<List<GpsPoint>>() {}.type
        return runCatching { gson.fromJson<List<GpsPoint>>(raw, type) }.getOrDefault(emptyList())
    }

    @TypeConverter
    fun fromKmSplits(splits: List<KmSplit>): String = gson.toJson(splits)

    @TypeConverter
    fun toKmSplits(raw: String): List<KmSplit> {
        if (raw.isBlank()) return emptyList()
        val type = object : TypeToken<List<KmSplit>>() {}.type
        return runCatching { gson.fromJson<List<KmSplit>>(raw, type) }.getOrDefault(emptyList())
    }

    @TypeConverter
    fun fromStringList(items: List<String>): String = gson.toJson(items)

    @TypeConverter
    fun toStringList(raw: String): List<String> {
        if (raw.isBlank()) return emptyList()
        val type = object : TypeToken<List<String>>() {}.type
        return runCatching { gson.fromJson<List<String>>(raw, type) }.getOrDefault(emptyList())
    }
}
