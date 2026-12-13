import java.util.Properties

plugins {
  alias(libs.plugins.android.application)
  alias(libs.plugins.compose.compiler)
  alias(libs.plugins.kotlin.serialization)
  alias(libs.plugins.google.services)
}

// Parse custom env file if present
val envFilePath = project.findProperty("envFile") as? String ?: "../env/production.json"
val envFile = file(envFilePath)
var apiBaseUrl = "https://api.vruttaant.app"
var appFlavor = "production"
var sentryDsn = ""

if (envFile.exists()) {
    try {
        val text = envFile.readText()
        val urlMatch = Regex("\"API_BASE_URL\"\\s*:\\s*\"([^\"]*)\"").find(text)
        val flavorMatch = Regex("\"FLAVOR\"\\s*:\\s*\"([^\"]*)\"").find(text)
        if (urlMatch != null) {
            apiBaseUrl = urlMatch.groupValues[1]
        }
        if (flavorMatch != null) {
            appFlavor = flavorMatch.groupValues[1]
        }
        val sentryMatch = Regex("\"SENTRY_DSN\"\\s*:\\s*\"([^\"]*)\"").find(text)
        if (sentryMatch != null) {
            sentryDsn = sentryMatch.groupValues[1]
        }
    } catch (e: Exception) {
        logger.warn("Failed to parse env file: $e")
    }
}

// Crash reporting (decision D6: Sentry). The DSN comes from the VRUTTAANT_SENTRY_DSN
// environment variable (CI secret) or SENTRY_DSN in the env file. Empty means off.
// SENTRY_PROGUARD_UUID links a release build to the R8 mapping uploaded for it, so
// Sentry can show readable stack traces.
System.getenv("VRUTTAANT_SENTRY_DSN")?.takeIf { it.isNotBlank() }?.let { sentryDsn = it }
val sentryProguardUuid = System.getenv("SENTRY_PROGUARD_UUID")?.takeIf { it.isNotBlank() } ?: ""

// Release signing. Values come from environment variables (CI) or from an
// untracked keystore.properties next to this file (local). When none are set
// the release build is left unsigned rather than signed with the debug key.
val keystoreProps = Properties().apply {
    val f = file("keystore.properties")
    if (f.exists()) f.inputStream().use { load(it) }
}
fun signingValue(envName: String, propName: String): String? =
    System.getenv(envName)?.takeIf { it.isNotBlank() }
        ?: keystoreProps.getProperty(propName)?.takeIf { it.isNotBlank() }

val releaseStoreFile = signingValue("VRUTTAANT_KEYSTORE_FILE", "storeFile")
val releaseStorePassword = signingValue("VRUTTAANT_KEYSTORE_PASSWORD", "storePassword")
val releaseKeyAlias = signingValue("VRUTTAANT_KEY_ALIAS", "keyAlias")
val releaseKeyPassword = signingValue("VRUTTAANT_KEY_PASSWORD", "keyPassword")
val hasReleaseSigning = listOf(releaseStoreFile, releaseStorePassword, releaseKeyAlias, releaseKeyPassword)
    .all { it != null }

// CI passes -PversionCode / -PversionName for releases.
val appVersionCode = (project.findProperty("versionCode") as? String)?.toIntOrNull() ?: 1
val appVersionName = (project.findProperty("versionName") as? String) ?: "0.7.0"

android {
    namespace = "com.example.mobile_app"
    compileSdk = 36
    defaultConfig {
        applicationId = "in.vruttaant.app"
        minSdk = 24
        targetSdk = 36
        versionCode = appVersionCode
        versionName = appVersionName
        
        buildConfigField("String", "API_BASE_URL", "\"$apiBaseUrl\"")
        buildConfigField("String", "FLAVOR", "\"$appFlavor\"")
        buildConfigField("String", "SENTRY_DSN", "\"$sentryDsn\"")
        buildConfigField("String", "SENTRY_PROGUARD_UUID", "\"$sentryProguardUuid\"")
    }

    signingConfigs {
        if (hasReleaseSigning) {
            create("release") {
                storeFile = file(releaseStoreFile!!)
                storePassword = releaseStorePassword
                keyAlias = releaseKeyAlias
                keyPassword = releaseKeyPassword
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt"), "proguard-rules.pro")
            if (hasReleaseSigning) {
                signingConfig = signingConfigs.getByName("release")
            }
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    buildFeatures {
      compose = true
      aidl = false
      buildConfig = true
      shaders = false
    }

    packaging {
      resources {
        excludes += "/META-INF/{AL2.0,LGPL2.1}"
      }
    }
}

kotlin {
    jvmToolchain(17)
}

dependencies {
  val composeBom = platform(libs.androidx.compose.bom)
  implementation(composeBom)
  androidTestImplementation(composeBom)

  // Core Android dependencies
  implementation(libs.androidx.core.ktx)
  implementation(libs.androidx.lifecycle.runtime.ktx)
  implementation(libs.androidx.activity.compose)

  // Arch Components
  implementation(libs.androidx.lifecycle.runtime.compose)
  implementation(libs.androidx.lifecycle.viewmodel.compose)

  // Compose
  implementation(libs.androidx.compose.ui)
  implementation(libs.androidx.compose.ui.tooling.preview)
  implementation(libs.androidx.compose.material3)
  implementation("androidx.compose.material:material-icons-core")
  implementation("androidx.compose.material:material-icons-extended")
  // Tooling
  debugImplementation(libs.androidx.compose.ui.tooling)
  // Instrumented tests
  androidTestImplementation(libs.androidx.compose.ui.test.junit4)
  debugImplementation(libs.androidx.compose.ui.test.manifest)

  // Local tests: jUnit, coroutines, Android runner
  testImplementation(libs.junit)
  testImplementation(libs.kotlinx.coroutines.test)
  testImplementation(libs.mockito.core)

  // Instrumented tests: jUnit rules and runners
  androidTestImplementation(libs.androidx.test.core)
  androidTestImplementation(libs.androidx.test.ext.junit)
  androidTestImplementation(libs.androidx.test.runner)
  androidTestImplementation(libs.androidx.test.espresso.core)

  // Navigation
  implementation(libs.androidx.navigation3.ui)
  implementation(libs.androidx.navigation3.runtime)
  implementation(libs.androidx.lifecycle.viewmodel.navigation3)

  // Network & Serialization
  implementation(libs.retrofit)
  implementation(libs.retrofit.converter.kotlinx.serialization)
  implementation(libs.okhttp)
  implementation(libs.okhttp.logging)
  implementation(libs.kotlinx.serialization.json)

  // Image Loading
  implementation(libs.coil.compose)
  implementation(libs.coil.network.okhttp)

  // Local Preferences DataStore
  implementation(libs.datastore.preferences)

  // Firebase
  implementation(platform(libs.firebase.bom))
  implementation(libs.firebase.messaging)

  // Crash reporting (decision D6)
  implementation(libs.sentry.android.core)
}

