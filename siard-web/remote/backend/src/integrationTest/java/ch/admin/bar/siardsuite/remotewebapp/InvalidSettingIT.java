package ch.admin.bar.siardsuite.remotewebapp;

import org.junit.jupiter.api.Test;

import java.time.Duration;
import java.util.Map;
import java.util.OptionalInt;

import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Spec requirement "Container deployment", scenario "Invalid setting", without Docker. */
class InvalidSettingIT {

    @Test
    void invalidSettingStopsTheApp() throws Exception {
        try (PackagedApp app = PackagedApp.launch(Map.of("SIARD_ARCHIVES_IDLE_TIMEOUT", "abc"))) {
            OptionalInt exitCode = app.awaitExit(PackagedApp.STARTUP_TIMEOUT);
            assertTrue(exitCode.isPresent(), "still running:\n" + String.join("\n", app.output()));
            assertNotEquals(0, exitCode.getAsInt());
            assertTrue(app.output().stream().anyMatch(line -> line.contains("siard.archives.idle-timeout")),
                    String.join("\n", app.output()));
        }
    }
}
