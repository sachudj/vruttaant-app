package com.example.vruttaant.service

import android.content.Context
import com.example.mobile_app.BuildConfig
import io.sentry.android.core.SentryAndroid

/**
 * Crash reporting with Sentry (decision D6).
 *
 * Off in debug builds and whenever no DSN was given at build time. Sends crashes and
 * ANRs only: no personal data, no screenshots, no view hierarchy
 * and no performance tracing. Matches docs/PLAY_DATA_SAFETY.md (Crash logs, Diagnostics).
 */
object CrashReporting {

    fun shouldEnable(dsn: String, isDebug: Boolean): Boolean = !isDebug && dsn.isNotBlank()

    fun releaseName(versionName: String, versionCode: Int): String =
        "in.vruttaant.app@$versionName+$versionCode"

    fun init(context: Context) {
        if (!shouldEnable(BuildConfig.SENTRY_DSN, BuildConfig.DEBUG)) return
        SentryAndroid.init(context) { options ->
            options.dsn = BuildConfig.SENTRY_DSN
            options.environment = BuildConfig.FLAVOR
            options.release = releaseName(BuildConfig.VERSION_NAME, BuildConfig.VERSION_CODE)
            if (BuildConfig.SENTRY_PROGUARD_UUID.isNotBlank()) {
                options.proguardUuid = BuildConfig.SENTRY_PROGUARD_UUID
            }
            options.isSendDefaultPii = false
            options.isAttachScreenshot = false
            options.isAttachViewHierarchy = false
            options.isEnableUserInteractionBreadcrumbs = false
            options.tracesSampleRate = null
        }
    }
}
