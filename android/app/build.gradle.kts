plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}
// Versi plugin disediakan lewat classpath buildscript di root project
// (plugin marker dari plugins.gradle.org tidak dipakai).

android {
    namespace = "com.orion.multiaiakun"
    compileSdk = 35
    buildToolsVersion = "35.0.1"

    defaultConfig {
        applicationId = "com.orion.multiaiakun"
        minSdk = 26
        targetSdk = 35
        versionCode = 4
        versionName = "1.0.0"
    }

    buildTypes {
        release {
            isMinifyEnabled = false
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation("androidx.webkit:webkit:1.12.1")
    implementation("androidx.core:core-ktx:1.13.1")
}
