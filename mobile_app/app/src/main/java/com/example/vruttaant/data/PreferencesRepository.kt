package com.example.vruttaant.data

import android.content.Context
import android.content.SharedPreferences

class PreferencesRepository(context: Context) {
    private val prefs: SharedPreferences = context.getSharedPreferences("vruttaant_prefs", Context.MODE_PRIVATE)

    companion object {
        private const val KEY_ONBOARDING_COMPLETED = "onboarding_completed"
        private const val KEY_ONBOARDING_CATEGORIES = "onboarding_categories"
        private const val KEY_PRIMARY_CATEGORY = "primary_category"
        private const val KEY_THEME_MODE = "theme_mode"
        private const val KEY_LANGUAGE_CODE = "language_code"
        private const val KEY_HIDDEN_SOURCES = "hidden_sources"
        private const val KEY_REGION_STATE = "region_state"
        private const val KEY_REGION_DISTRICT = "region_district"
        private const val KEY_PERSONALIZATION = "personalization"
        private const val KEY_ACCEPTED_POLICY = "accepted_policy_version"
        private const val KEY_NOTIFICATION_PERMISSION_ASKED = "notification_permission_asked"
    }

    var onboardingCompleted: Boolean
        get() = prefs.getBoolean(KEY_ONBOARDING_COMPLETED, false)
        set(value) = prefs.edit().putBoolean(KEY_ONBOARDING_COMPLETED, value).apply()

    var onboardingCategories: Set<String>
        get() = prefs.getStringSet(KEY_ONBOARDING_CATEGORIES, emptySet()) ?: emptySet()
        set(value) = prefs.edit().putStringSet(KEY_ONBOARDING_CATEGORIES, value).apply()

    var primaryCategory: String?
        get() = prefs.getString(KEY_PRIMARY_CATEGORY, null)
        set(value) = prefs.edit().putString(KEY_PRIMARY_CATEGORY, value).apply()

    var themeMode: String
        get() = prefs.getString(KEY_THEME_MODE, "system") ?: "system"
        set(value) = prefs.edit().putString(KEY_THEME_MODE, value).apply()

    var languageCode: String
        get() = prefs.getString(KEY_LANGUAGE_CODE, "en") ?: "en"
        set(value) = prefs.edit().putString(KEY_LANGUAGE_CODE, value).apply()

    /** Source names the reader chose not to see. */
    var hiddenSources: Set<String>
        get() = prefs.getStringSet(KEY_HIDDEN_SOURCES, emptySet())?.toSet() ?: emptySet()
        set(value) = prefs.edit().putStringSet(KEY_HIDDEN_SOURCES, value.toSet()).apply()

    /** Home state (ISO 3166-2:IN code) for local news; empty when not set. */
    var regionState: String
        get() = prefs.getString(KEY_REGION_STATE, "") ?: ""
        set(value) = prefs.edit().putString(KEY_REGION_STATE, value).apply()

    var regionDistrict: String
        get() = prefs.getString(KEY_REGION_DISTRICT, "") ?: ""
        set(value) = prefs.edit().putString(KEY_REGION_DISTRICT, value).apply()

    /** Reader's choice to link reading activity to their account (DPDP consent). */
    var personalization: Boolean
        get() = prefs.getBoolean(KEY_PERSONALIZATION, true)
        set(value) = prefs.edit().putBoolean(KEY_PERSONALIZATION, value).apply()

    /** Privacy policy version the reader accepted during onboarding; empty when none. */
    var acceptedPolicyVersion: String
        get() = prefs.getString(KEY_ACCEPTED_POLICY, "") ?: ""
        set(value) = prefs.edit().putString(KEY_ACCEPTED_POLICY, value).apply()

    /** Whether the app already asked for the Android 13+ notification permission. */
    var notificationPermissionAsked: Boolean
        get() = prefs.getBoolean(KEY_NOTIFICATION_PERMISSION_ASKED, false)
        set(value) = prefs.edit().putBoolean(KEY_NOTIFICATION_PERMISSION_ASKED, value).apply()

    fun clear() {
        prefs.edit().clear().apply()
    }
}
