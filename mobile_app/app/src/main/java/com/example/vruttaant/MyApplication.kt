package com.example.vruttaant

import android.app.Application
import coil3.ImageLoader
import coil3.PlatformContext
import coil3.SingletonImageLoader
import coil3.network.okhttp.OkHttpNetworkFetcherFactory
import com.example.vruttaant.service.CrashReporting
import com.example.vruttaant.service.NotificationChannels

class MyApplication : Application(), SingletonImageLoader.Factory {
    override fun onCreate() {
        super.onCreate()
        // First, so crashes during start-up are reported too.
        CrashReporting.init(this)
        // The channel must exist before the first push arrives in the background.
        NotificationChannels.ensure(this)
    }

    override fun newImageLoader(context: PlatformContext): ImageLoader {
        return ImageLoader.Builder(context)
            .components {
                add(OkHttpNetworkFetcherFactory())
            }
            .build()
    }
}
