package com.example.vruttaant.ui.feed

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import java.util.Locale

/**
 * Reads a story aloud with the phone's text-to-speech engine, in the story's
 * language (Indian locale: en-IN, hi-IN, kn-IN). Nothing is sent to a server.
 */
class ReadAloud(context: Context) : TextToSpeech.OnInitListener {
    private val mainHandler = Handler(Looper.getMainLooper())
    private val tts = TextToSpeech(context.applicationContext, this)
    private var ready = false

    /** Id of the story being read, or null. */
    var speakingId by mutableStateOf<String?>(null)
        private set

    override fun onInit(status: Int) {
        ready = status == TextToSpeech.SUCCESS
        if (!ready) return
        tts.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
            override fun onStart(utteranceId: String?) {}

            override fun onDone(utteranceId: String?) {
                finished(utteranceId)
            }

            @Deprecated("Deprecated in Java")
            override fun onError(utteranceId: String?) {
                finished(utteranceId)
            }

            override fun onError(utteranceId: String?, errorCode: Int) {
                finished(utteranceId)
            }
        })
    }

    private fun finished(utteranceId: String?) {
        mainHandler.post {
            if (speakingId == utteranceId) speakingId = null
        }
    }

    /**
     * Start reading. Returns false when text-to-speech is not ready or the
     * phone has no voice for the language.
     */
    fun speak(id: String, text: String, languageCode: String): Boolean {
        if (!ready || text.isBlank()) return false
        val locale = Locale.forLanguageTag("${languageCode.ifBlank { "en" }}-IN")
        val result = tts.setLanguage(locale)
        if (result == TextToSpeech.LANG_MISSING_DATA || result == TextToSpeech.LANG_NOT_SUPPORTED) {
            return false
        }
        val queued = tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, id)
        if (queued != TextToSpeech.SUCCESS) return false
        speakingId = id
        return true
    }

    fun stop() {
        if (ready) tts.stop()
        speakingId = null
    }

    fun shutdown() {
        stop()
        tts.shutdown()
    }
}
