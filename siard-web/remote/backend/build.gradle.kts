plugins {
    java
    alias(libs.plugins.quarkus)
}

description = "SIARD Suite Remote Web App Backend"

base {
    archivesName.set("siard-suite-remote-web-app-backend")
}

// JVM flags siard-api needs, defined once in siard-web/build.gradle.kts for all web modules
@Suppress("UNCHECKED_CAST")
val siardJvmArgs = extra["siardApiJvmArgs"] as List<String>

// The server-hosted app (remote web app design D5): the core plus the frontend, never siard-cmd or
// a JDBC driver (verifyRemoteBoundary below). The deliverable is the Quarkus fast-jar in a container
// (src/main/docker/Dockerfile.jvm), so there is no jpackage/runtime packaging.
dependencies {
    // advisory (not enforced) platform, see the local backend: the strictly() pins below must win
    implementation(platform(libs.quarkus.bom))
    implementation("io.quarkus:quarkus-rest")
    implementation("io.quarkus:quarkus-rest-jackson")
    implementation("io.quarkus:quarkus-smallrye-health")
    implementation("io.quarkus:quarkus-smallrye-openapi")
    implementation("io.quarkus:quarkus-arc")

    implementation(project(":siard-web:backend-core"))
    // the built frontend, served from META-INF/resources
    implementation(project(":siard-web:remote:frontend"))

    // the core's JAXB/activation pins do not win against the BOM transitively (restructure design R2)
    implementation("org.glassfish.jaxb:jaxb-runtime") { version { strictly("2.3.9") } }
    implementation("org.glassfish.jaxb:jaxb-core") { version { strictly("2.3.0.1") } }
    implementation("org.glassfish.jaxb:txw2") { version { strictly("2.3.9") } }
    implementation("jakarta.activation:jakarta.activation-api") { version { strictly("1.2.2") } }

    testImplementation("io.quarkus:quarkus-junit5")
    testImplementation("io.rest-assured:rest-assured")
    // SharedApiDescriptionTest's base class
    testImplementation(testFixtures(project(":siard-web:backend-core")))
    testRuntimeOnly(libs.junit.platform.launcher)
}

tasks.withType<Test>().configureEach {
    jvmArgs(siardJvmArgs)
    // temp files below build/, so the tests also run where the system temp folder is not writable
    systemProperty("java.io.tmpdir", temporaryDir.absolutePath)
    // the archive fixtures are read in place, never copied
    systemProperty("siard.testfiles", project(":siard-api").file("src/test/resources/testfiles").absolutePath)
}

tasks.test {
    useJUnitPlatform { excludeTags("environment") }
    // the shared API must appear unchanged in this app's description (archive design D10)
    val coreOpenApi = project(":siard-web:backend-core").file("openapi.yaml")
    val appOpenApi = file("../openapi.yaml")
    inputs.files(coreOpenApi, appOpenApi)
    systemProperty("siard.openapi.core", coreOpenApi.absolutePath)
    systemProperty("siard.openapi.app", appOpenApi.absolutePath)
}

// spec "Container deployment", scenario "Setting through the environment", without Docker: the
// tests tagged "environment" run with the setting as an environment variable
val environmentTest = tasks.register<Test>("environmentTest") {
    description = "Runs the tests that read their settings from environment variables."
    group = "verification"
    testClassesDirs = sourceSets.test.get().output.classesDirs
    classpath = sourceSets.test.get().runtimeClasspath
    useJUnitPlatform { includeTags("environment") }
    environment("SIARD_ARCHIVES_MAX_PER_SCOPE", "1")
}

// src/integrationTest (source set and quarkusIntTest task come from the Quarkus plugin) starts the
// packaged app as a separate process, for scenarios that need the production profile
tasks.named<Test>("quarkusIntTest") {
    systemProperty("siard.api-jvm-args", siardJvmArgs.joinToString("\n"))
}

// The image sets the JVM flags by hand (Dockerfile.jvm); the tests only use siardJvmArgs, so a flag
// missing from the image would fail only in the deployed app
val dockerfile = layout.projectDirectory.file("src/main/docker/Dockerfile.jvm")
val verifyDockerfileJvmArgs = tasks.register("verifyDockerfileJvmArgs") {
    description = "Fails if Dockerfile.jvm lacks one of the JVM flags siard-api needs."
    group = "verification"
    inputs.file(dockerfile)
    inputs.property("siardJvmArgs", siardJvmArgs)
    doLast {
        val missing = siardJvmArgs.filterNot { it in dockerfile.asFile.readText() }
        if (missing.isNotEmpty()) {
            throw GradleException("${dockerfile.asFile} lacks these JVM flags in JAVA_OPTS_APPEND:\n  " +
                missing.joinToString("\n  "))
        }
    }
}

// OpenAPI description: written to build/openapi/ by quarkusBuild (cache output declared in
// siard-web/build.gradle.kts); the committed copy is ../openapi.yaml
val generatedOpenApi = layout.buildDirectory.file("openapi/openapi.yaml")
val committedOpenApi = layout.projectDirectory.file("../openapi.yaml")

val openApiCheck = tasks.register("openApiCheck") {
    description = "Fails if the generated OpenAPI description differs from the committed openapi.yaml."
    group = "verification"
    dependsOn("quarkusBuild")
    inputs.files(generatedOpenApi, committedOpenApi)
    doLast {
        val generated = generatedOpenApi.get().asFile
        val committed = committedOpenApi.asFile
        if (!generated.isFile) {
            throw GradleException("$generated was not written by quarkusBuild")
        }
        // line endings may differ after a Windows checkout
        fun normalized(file: File) = file.readText().replace("\r\n", "\n")
        if (!committed.isFile || normalized(generated) != normalized(committed)) {
            throw GradleException(
                "The API changed: ${committed.canonicalPath} is out of date. Run " +
                    "./gradlew :siard-web:remote:backend:openApiUpdate, then commit openapi.yaml."
            )
        }
    }
}

tasks.register("openApiUpdate") {
    description = "Copies the generated OpenAPI description to the committed openapi.yaml."
    group = "build"
    dependsOn("quarkusBuild")
    doLast {
        generatedOpenApi.get().asFile.copyTo(committedOpenApi.asFile, overwrite = true)
    }
}

// Boundary of the remote backend (web-module-boundaries): a server on the internal network must not
// be able to open database connections. The forbidden lists are shared with verifyCoreBoundary.
@Suppress("UNCHECKED_CAST")
val forbiddenProjects = extra["webForbiddenProjects"] as List<String>
@Suppress("UNCHECKED_CAST")
val forbiddenGroups = extra["webForbiddenDriverGroups"] as Set<String>
val forbiddenGroupPrefixes = extra["webForbiddenDriverGroupPrefixes"] as List<*>
val forbiddenJarNames = extra["webForbiddenDriverJarNames"] as Regex

val verifyRemoteBoundary = tasks.register("verifyRemoteBoundary") {
    description = "Fails if siard-cmd, a jdbc-* module, the local app or a JDBC driver is on the remote backend's runtime classpath."
    group = "verification"
    val runtimeClasspath = configurations.runtimeClasspath
    inputs.files(runtimeClasspath)
    doLast {
        val offending = mutableListOf<String>()
        runtimeClasspath.get().incoming.resolutionResult.allComponents.forEach { component ->
            when (val id = component.id) {
                is ProjectComponentIdentifier ->
                    if (forbiddenProjects.any { id.projectPath.startsWith(it) }) offending += "project ${id.projectPath}"
                is ModuleComponentIdentifier ->
                    if (id.group in forbiddenGroups || forbiddenGroupPrefixes.any { id.group.startsWith(it as String) }) {
                        offending += id.displayName
                    }
            }
        }
        runtimeClasspath.get().files.filter { forbiddenJarNames.matches(it.name) }
            .forEach { offending += "jar ${it.name}" }
        if (offending.isNotEmpty()) {
            throw GradleException(
                "siard-web:remote:backend must not depend on siard-cmd, a jdbc-* module, the local app or a " +
                    "JDBC driver (web-module-boundaries). Found:\n  " + offending.distinct().joinToString("\n  ")
            )
        }
    }
}

tasks.named("check") {
    dependsOn(verifyRemoteBoundary, verifyDockerfileJvmArgs, openApiCheck, environmentTest, "quarkusIntTest")
}
