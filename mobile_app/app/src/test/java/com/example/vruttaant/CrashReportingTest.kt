package com.example.vruttaant

import com.example.vruttaant.service.CrashReporting
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class CrashReportingTest {

    private val dsn = "https://public@o0.ingest.sentry.io/0"

    @Test
    fun `off without a DSN`() {
        assertFalse(CrashReporting.shouldEnable("", isDebug = false))
        assertFalse(CrashReporting.shouldEnable("   ", isDebug = false))
    }

    @Test
    fun `off in debug builds`() {
        assertFalse(CrashReporting.shouldEnable(dsn, isDebug = true))
    }

    @Test
    fun `on in release builds with a DSN`() {
        assertTrue(CrashReporting.shouldEnable(dsn, isDebug = false))
    }

    @Test
    fun `release name matches the app id and version`() {
        assertEquals("in.vruttaant.app@1.2.3+1002003", CrashReporting.releaseName("1.2.3", 1002003))
    }
}
