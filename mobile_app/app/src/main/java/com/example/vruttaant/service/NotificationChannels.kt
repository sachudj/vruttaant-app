package com.example.vruttaant.service

import android.Manifest
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.content.ContextCompat
import com.example.vruttaant.data.PreferencesRepository
import com.example.vruttaant.ui.theme.Localizations

object NotificationChannels {
    /** Must match ANDROID_CHANNEL_ID in backend/src/services/pushNotificationService.js. */
    const val NEWS = "news_updates"

    /** Create (or rename, after a language change) the news channel. Safe to call often. */
    fun ensure(context: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val language = PreferencesRepository(context).languageCode
        val channel = NotificationChannel(
            NEWS,
            Localizations.getString("notif_channel_news", language),
            NotificationManager.IMPORTANCE_DEFAULT
        ).apply {
            description = Localizations.getString("notif_channel_news_desc", language)
        }
        context.getSystemService(NotificationManager::class.java)?.createNotificationChannel(channel)
    }

    /** Android 13+ needs the runtime permission; earlier versions always allow. */
    fun canPost(context: Context): Boolean =
        Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU ||
            ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) ==
            PackageManager.PERMISSION_GRANTED
}
