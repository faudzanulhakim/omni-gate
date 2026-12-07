dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        // Repo lokal yang diisi otomatis lewat curl oleh tools/seed-and-build.sh
        maven { url = uri("file:///home/hatch/workspace/multi-ai-akun/tools/local-repo") }
        google()
        // Mirror resmi Google untuk Maven Central (repo.maven.apache.org tidak stabil dari jaringan build ini)
        maven { url = uri("https://maven-central.storage-download.googleapis.com/maven2") }
    }
}
rootProject.name = "MultiAiAkun"
include(":app")
