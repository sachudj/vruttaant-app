package com.example.vruttaant

import com.example.vruttaant.data.Regions
import com.example.vruttaant.ui.theme.Localizations
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class LocalizationsTest {

    private val placeholder = Regex("\\{[a-z_]+\\}")

    private fun placeholders(text: String) = placeholder.findAll(text).map { it.value }.toSet()

    @Test
    fun everyLaunchLanguageHasEveryKey() {
        val english = Localizations.en.keys
        for ((code, map) in listOf("hi" to Localizations.hi, "kn" to Localizations.kn)) {
            assertEquals("missing keys in $code", emptySet<String>(), english - map.keys)
            assertEquals("extra keys in $code", emptySet<String>(), map.keys - english)
        }
    }

    @Test
    fun translationsKeepThePlaceholders() {
        for ((key, text) in Localizations.en) {
            val expected = placeholders(text)
            assertEquals("hi: $key", expected, placeholders(Localizations.hi.getValue(key)))
            assertEquals("kn: $key", expected, placeholders(Localizations.kn.getValue(key)))
        }
    }

    @Test
    fun kannadaTextIsKannada() {
        val kannada = Regex("[\\u0C80-\\u0CFF]")
        val brandOrCode = setOf("sign_in_with_google", "sign_in_with_apple")
        for ((key, text) in Localizations.kn) {
            if (key in brandOrCode) continue
            assertTrue("kn: $key is not in Kannada script", kannada.containsMatchIn(text))
        }
    }

    @Test
    fun getStringFallsBackToEnglish() {
        assertEquals("ಉಳಿಸಿ", Localizations.getString("save", "kn"))
        assertEquals("Save", Localizations.getString("save", "fr"))
        assertEquals("no_such_key", Localizations.getString("no_such_key", "kn"))
    }

    @Test
    fun launchLanguagesAreEnglishHindiKannada() {
        assertEquals(listOf("en", "hi", "kn"), Localizations.uiLanguages)
    }

    @Test
    fun regionsMatchTheBackendCounts() {
        assertEquals(36, Regions.states.size)
        assertEquals(31, Regions.districtsOf("KA").size)
        assertEquals("ಮೈಸೂರು", Regions.districts.first { it.id == "mysuru" }.label("kn"))
        assertEquals("Not a state", Regions.state("ZZ")?.en ?: "Not a state")
    }
}
