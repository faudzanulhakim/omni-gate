buildscript {
    repositories {
        maven { url = uri("file:///home/hatch/workspace/multi-ai-akun/tools/local-repo") }
        google()
        maven { url = uri("https://maven-central.storage-download.googleapis.com/maven2") }
    }
    dependencies {
        classpath("com.android.tools.build:gradle:8.7.3")
        classpath("org.jetbrains.kotlin:kotlin-gradle-plugin:2.0.21")
    }
}
