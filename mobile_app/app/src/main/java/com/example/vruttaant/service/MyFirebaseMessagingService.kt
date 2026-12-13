package com.example.vruttaant.service

import android.app.PendingIntent
import android.content.Intent
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import com.example.mobile_app.BuildConfig
import com.example.mobile_app.R
import com.example.vruttaant.MainActivity
import com.example.vruttaant.data.AuthRepository
import com.example.vruttaant.data.api.NewsApiService
import com.example.vruttaant.data.model.DeviceRegisterRequest
import com.google.firebase.messaging.FirebaseMessagingService
import com.google.firebase.messaging.RemoteMessage
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import retrofit2.Retrofit
import retrofit2.converter.kotlinx.serialization.asConverterFactory
import kotlinx.serialization.json.Json

class MyFirebaseMessagingService : FirebaseMessagingService() {

    override fun onNewToken(token: String) {
        super.onNewToken(token)

        val authRepository = AuthRepository(applicationContext)
        val accessToken = authRepository.accessToken
        if (!accessToken.isNullOrEmpty()) {
            val baseUrl = BuildConfig.API_BASE_URL
            CoroutineScope(Dispatchers.IO).launch {
                try {
                    val client = OkHttpClient.Builder().addInterceptor { chain ->
                        chain.proceed(
                            chain.request().newBuilder()
                                .addHeader("Authorization", "Bearer $accessToken")
                                .build()
                        )
                    }.build()

                    val json = Json { ignoreUnknownKeys = true }
                    val retrofit = Retrofit.Builder()
                        .baseUrl(baseUrl)
                        .client(client)
                        .addConverterFactory(json.asConverterFactory("application/json".toMediaType()))
                        .build()

                    val api = retrofit.create(NewsApiService::class.java)
                    api.registerNotificationDevice(
                        DeviceRegisterRequest(
                            token = token,
                            platform = "android",
                            deviceName = "Android Native Device"
                        )
                    )
                } catch (e: Exception) {
                    // Ignore registration errors
                }
            }
        }
    }

    /**
     * Called for every message while the app is open (in the background Android shows
     * notification messages itself, on the channel the server names).
     */
    override fun onMessageReceived(message: RemoteMessage) {
        super.onMessageReceived(message)
        val title = message.notification?.title ?: message.data["title"] ?: return
        val body = message.notification?.body ?: message.data["body"].orEmpty()
        if (!NotificationChannels.canPost(this)) return
        NotificationChannels.ensure(this)

        val openApp = Intent(this, MainActivity::class.java).apply {
            flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            message.data.forEach { (key, value) -> putExtra(key, value) }
        }
        val pendingIntent = PendingIntent.getActivity(
            this,
            message.messageId?.hashCode() ?: 0,
            openApp,
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT
        )
        val notification = NotificationCompat.Builder(this, NotificationChannels.NEWS)
            .setSmallIcon(R.drawable.ic_stat_news)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setAutoCancel(true)
            .setContentIntent(pendingIntent)
            .build()
        try {
            NotificationManagerCompat.from(this).notify(message.messageId?.hashCode() ?: title.hashCode(), notification)
        } catch (e: SecurityException) {
            // Permission revoked between the check and the call.
        }
    }
}
