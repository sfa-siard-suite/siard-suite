// :siard-web groups the web modules: the shared backend core and the web apps. It is also the root of
// the npm workspace of the frontends (design R5): one Node version, one lockfile, one `npm ci`.

plugins {
    base
    alias(libs.plugins.node.gradle)
    // loaded once here for all web modules: with the plugin loaded per module, its shared build
    // service fails across the classloaders of three sibling projects (core, local, remote)
    alias(libs.plugins.quarkus) apply false
}

// Node is downloaded by the build, so no local Node installation is required. The version comes from
// .nvmrc, the single place to change it (mise.toml mirrors it). The frontend projects share this
// download (their node.workDir points here) and run their npm scripts after this project's npmInstall.
node {
    version.set(file(".nvmrc").readText().trim())
    download.set(true)
    npmInstallCommand.set("ci")
}

tasks.npmInstall {
    // npm ci installs every workspace, so their package.json files are inputs too
    inputs.files(fileTree(".") { include("*/package.json", "*/*/package.json"); exclude("**/node_modules/**") })
}

subprojects {
    // JVM flags siard-api needs at runtime, for the web modules' tests, launchers and packaged
    // runtimes (restructure-into-siard-web design R2). Set here and not in backend-core, because an
    // extra property is only visible to the project that sets it and its subprojects, and the apps
    // are siblings of the core. xercesSaxParserFactory comes from the root build.
    extra["siardApiJvmArgs"] = listOf(
        extra["xercesSaxParserFactory"] as String,
        "--add-opens=java.xml/com.sun.org.apache.xerces.internal.jaxp=ALL-UNNAMED",
        "--add-opens=java.xml/com.sun.org.apache.xalan.internal.xsltc.trax=ALL-UNNAMED",
        "--add-opens=java.base/java.lang=ALL-UNNAMED"
    )

    // What must never be on the runtime classpath of the core (verifyCoreBoundary) or the remote
    // backend (verifyRemoteBoundary), checked by one function so the two checks cannot drift
    // (web-module-boundaries; remote web app design D7). Takes the runtime classpath and the
    // project path prefixes the module forbids beyond siard-cmd, the jdbc-* modules and the local
    // app; returns the offending components, empty if there are none.
    val forbiddenProjects = listOf(":siard-cmd", ":jdbc-", ":siard-web:local")
    // JDBC driver groups: PostgreSQL, MySQL, MS SQL Server, MariaDB, DB2, the DB2 license jar, MS Access
    val forbiddenGroups = setOf(
        "org.postgresql", "com.mysql", "com.microsoft.sqlserver", "org.mariadb.jdbc", "com.ibm.db2",
        "com.mysitex.sx.lib", "com.healthmarketscience.jackcess"
    )
    // the DB2 driver is a local jar file in jdbc-db2/lib, not a module; ojdbc catches a local Oracle driver jar
    val forbiddenJarNames = Regex("^(ojdbc|db2jcc).*\\.jar$")
    extra["webForbiddenDependencies"] = { runtimeClasspath: Configuration, moreForbiddenProjects: List<String> ->
        val projects = forbiddenProjects + moreForbiddenProjects
        val offending = mutableListOf<String>()
        runtimeClasspath.incoming.resolutionResult.allComponents.forEach { component ->
            when (val id = component.id) {
                is ProjectComponentIdentifier ->
                    if (projects.any { id.projectPath.startsWith(it) }) offending += "project ${id.projectPath}"
                is ModuleComponentIdentifier ->
                    if (id.group in forbiddenGroups || id.group.startsWith("com.oracle")) offending += id.displayName
            }
        }
        runtimeClasspath.files.filter { forbiddenJarNames.matches(it.name) }.forEach { offending += "jar ${it.name}" }
        offending.distinct()
    }

    // Every Quarkus module writes its OpenAPI description to build/openapi (store-schema-directory)
    // as a side effect of the augmentation, which the Quarkus plugin does not declare as an output:
    // a build cache hit of quarkusAppPartsBuild (the task running the augmentation) would leave the
    // file missing and fail openApiCheck. Declaring it makes the cache store and restore it. The input
    // property changes the cache key once, so entries stored without the file are not reused.
    plugins.withId("io.quarkus") {
        tasks.named("quarkusAppPartsBuild") {
            outputs.dir(layout.buildDirectory.dir("openapi"))
            inputs.property("openapi-output-tracking", "1")
        }
    }
}

// ./gradlew :siard-web:check runs the checks of every web module (design R9)
tasks.named("check") {
    dependsOn(
        ":siard-web:backend-core:check",
        ":siard-web:frontend-shared:check",
        ":siard-web:local:check",
        ":siard-web:remote:check"
    )
}
