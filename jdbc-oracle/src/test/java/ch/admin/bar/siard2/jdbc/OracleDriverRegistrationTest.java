package ch.admin.bar.siard2.jdbc;

import org.junit.jupiter.api.Test;
import org.testcontainers.containers.OracleContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.Collections;
import java.util.Properties;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Spec oracle-archive-export: the native driver stays registered and usable once the wrapper is loaded (design D6). */
@Testcontainers
class OracleDriverRegistrationTest {

    @Container
    static OracleContainer db = new OracleContainer("gvenzl/oracle-xe:21-slim-faststart");

    @Test
    void native_driver_keeps_working_after_the_wrapper_is_loaded() throws SQLException {
        OracleDriver wrapper = new OracleDriver();

        for (int i = 0; i < 2; i++) {
            try (Connection connection = wrapper.connect(db.getJdbcUrl(), credentials(db.getPassword()));
                 Statement statement = connection.createStatement()) {
                assertInstanceOf(OracleConnection.class, connection);
                statement.setQueryTimeout(10);
                try (ResultSet resultSet = statement.executeQuery("SELECT 1 FROM DUAL")) {
                    assertTrue(resultSet.next());
                    assertEquals(1, resultSet.getInt(1));
                }
            }
        }
        assertTrue(Collections.list(DriverManager.getDrivers()).stream()
                              .anyMatch(driver -> driver.getClass().getName().equals("oracle.jdbc.OracleDriver")),
                   "native Oracle driver must stay registered");
    }

    @Test
    void rejected_password_through_the_wrapper() {
        String wrongPassword = "wrongSecret278";

        SQLException exception = assertThrows(SQLException.class,
                () -> new OracleDriver().connect(db.getJdbcUrl(), credentials(wrongPassword)));

        assertTrue(exception.getMessage().contains("ORA-01017"), exception.getMessage());
        assertFalse(exception.getMessage().contains(wrongPassword));
    }

    private static Properties credentials(String password) {
        Properties info = new Properties();
        info.put("user", db.getUsername());
        info.put("password", password);
        return info;
    }
}
