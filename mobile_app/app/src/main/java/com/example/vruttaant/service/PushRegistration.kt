package com.example.vruttaant.service

import android.os.Build
import com.example.vruttaant.data.api.NewsApiService
import com.example.vruttaant.data.model.DeviceRegisterRequest
import com.google.firebase.messaging.FirebaseMessaging
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlin.coroutines.resume

/**
 * Sends this phone's push token to the server for the signed-in reader. Called after sign-in and
 * on app start; onNewToken alone is not enough because the first token usually arrives before
 * the reader signs in.
 */
object PushRegistration {
    suspend fun registerCurrentToken(api: NewsApiService): Boolean {
        val token = currentToken() ?: return false
        return try {
            api.registerNotificationDevice(
                DeviceRegisterRequest(
                    token = token,
                    platform = "android",
                    deviceName = "${Build.MANUFACTURER} ${Build.MODEL}".trim()
                )
            ).success
        } catch (e: Exception) {
            false
        }
    }

    private suspend fun currentToken(): String? = suspendCancellableCoroutine { cont ->
        try {
            FirebaseMessaging.getInstance().token.addOnCompleteListener { task ->
                cont.resume(if (task.isSuccessful) task.result else null)
            }
        } catch (e: Exception) {
            // Firebase not configured (e.g. a build without google-services.json).
            cont.resume(null)
        }
    }
}
