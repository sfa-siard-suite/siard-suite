package ch.admin.bar.siard2.jdbc.legacy;

import ch.admin.bar.siard2.jdbc.OracleConnection;
import ch.admin.bar.siard2.jdbc.OracleDriver;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.testcontainers.containers.OracleContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.sql.Connection;
import java.sql.Driver;
import java.sql.DriverPropertyInfo;
import java.sql.SQLException;
import java.util.Properties;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertSame;
import static org.junit.jupiter.api.Assertions.assertTrue;

@Testcontainers
class OracleDriverTest {

    private static final String INVALID_URL = "jdbc:sqlserver://localhost";

    @Container
    static final OracleContainer db = new OracleContainer("gvenzl/oracle-xe:21-slim-faststart");

    private Driver driver;
    private Connection connection;

    @BeforeEach
    void connect() throws SQLException {
        // not through the DriverManager: the native Oracle driver stays registered there
        driver = new OracleDriver();
        Properties info = new Properties();
        info.put("user", db.getUsername());
        info.put("password", db.getPassword());
        connection = driver.connect(db.getJdbcUrl(), info);
    }

    @AfterEach
    void disconnect() throws SQLException {
        if (connection != null) {
            assertFalse(connection.isClosed(), "Connection cannot be closed!");
            connection.close();
        }
    }

    @Test
    void wraps_driver_and_connection() {
        assertSame(OracleDriver.class, driver.getClass());
        assertSame(OracleConnection.class, connection.getClass(), "Choice of connection wrapper failed!");
    }

    @Test
    void is_jdbc_compliant() {
        assertTrue(driver.jdbcCompliant(), "Oracle driver not JDBC compliant!");
    }

    @Test
    void accepts_only_oracle_urls() throws SQLException {
        assertTrue(driver.acceptsURL(db.getJdbcUrl()), "Valid Oracle URL not accepted!");
        assertFalse(driver.acceptsURL(INVALID_URL), "Invalid Oracle URL accepted!");
    }

    @Test
    void delegates_version_to_wrapped_driver() {
        // don't pin the vendor driver's version
        assertTrue(driver.getMajorVersion() > 0, "Driver reports no major version!");
        assertTrue(driver.getMinorVersion() >= 0, "Driver reports no minor version!");
    }

    @Test
    void reports_driver_properties() throws SQLException {
        DriverPropertyInfo[] properties = driver.getPropertyInfo(db.getJdbcUrl(), new Properties());
        assertTrue(properties.length > 0, "Driver reports no properties!");
    }
}
