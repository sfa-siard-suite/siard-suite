# Spec Delta

## ADDED Requirements

### Requirement: Backend core carries no remote-app code

The shared backend core SHALL NOT depend on the remote web app's modules and SHALL NOT reference its package `ch.admin.bar.siardsuite.remotewebapp`, so that the core stays usable by every app.

#### Scenario: Core has no dependency on the remote module
- **GIVEN** the shared backend core as built
- **WHEN** `./gradlew :siard-web:backend-core:check` verifies its resolved runtime classpath
- **THEN** the check passes and no resolved dependency is a `:siard-web:remote:*` project

#### Scenario: A dependency on the remote app is added
- **GIVEN** the core declares a dependency on `:siard-web:remote:backend`
- **WHEN** `./gradlew :siard-web:backend-core:check` runs
- **THEN** the build fails with a message naming `:siard-web:remote:backend`

#### Scenario: Core classes do not reference the remote package
- **GIVEN** the compiled classes of the core
- **WHEN** they are scanned for references to the package `ch.admin.bar.siardsuite.remotewebapp`
- **THEN** no class references it

### Requirement: Remote backend carries no archiving or driver code

The remote web app's backend SHALL NOT have `siard-cmd`, any `jdbc-*` module or any JDBC driver on its runtime classpath, so that a server on the internal network cannot connect to databases.

#### Scenario: Remote classpath is clean
- **GIVEN** the remote backend as built
- **WHEN** `./gradlew :siard-web:remote:check` verifies its resolved runtime classpath
- **THEN** the check passes
- **AND** no resolved dependency belongs to `siard-cmd`, a `jdbc-*` module, or the PostgreSQL, MySQL, MariaDB, MS SQL Server, Oracle, DB2 or Access (Jackcess) drivers

#### Scenario: A forbidden dependency is added to the remote backend
- **GIVEN** the remote backend declares a dependency on `siard-cmd` or on the PostgreSQL driver
- **WHEN** `./gradlew :siard-web:remote:check` runs
- **THEN** the build fails with a message naming the forbidden dependency

#### Scenario: No JDBC driver is registered by the remote backend
- **GIVEN** the remote backend's tests running on its runtime classpath
- **WHEN** `java.sql.DriverManager.getDrivers()` is enumerated
- **THEN** the result is empty
