package ch.admin.bar.siardsuite.remotewebapp;

import ch.admin.bar.siardsuite.webcore.testing.SharedApiDescriptionTestBase;

import java.nio.file.Path;

/** The shared API appears unchanged in the remote app's description (backend-core test fixture). */
class SharedApiDescriptionTest extends SharedApiDescriptionTestBase {

    SharedApiDescriptionTest() {
        super(Path.of(System.getProperty("siard.openapi.core")), Path.of(System.getProperty("siard.openapi.app")),
                ":siard-web:remote:backend");
    }
}
