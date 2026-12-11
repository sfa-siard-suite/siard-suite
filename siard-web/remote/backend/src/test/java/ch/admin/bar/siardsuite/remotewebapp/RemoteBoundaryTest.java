package ch.admin.bar.siardsuite.remotewebapp;

import org.junit.jupiter.api.Test;

import java.sql.DriverManager;
import java.util.Collections;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;

/** Spec requirement "Remote backend carries no archiving or driver code"; the classpath is checked by verifyRemoteBoundary. */
class RemoteBoundaryTest {

    @Test
    void noJdbcDriverIsRegistered() {
        List<String> drivers = Collections.list(DriverManager.getDrivers()).stream()
                .map(driver -> driver.getClass().getName())
                .toList();
        assertEquals(List.of(), drivers);
    }
}
