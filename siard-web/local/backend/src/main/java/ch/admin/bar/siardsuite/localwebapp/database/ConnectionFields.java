package ch.admin.bar.siardsuite.localwebapp.database;

import java.util.Optional;

/**
 * The checks of the connection details form, shared by saving a profile and starting a database
 * preview so both answer the same 400 for the same input.
 */
public final class ConnectionFields {

    private static final int MIN_PORT = 1;
    private static final int MAX_PORT = 65535;

    private ConnectionFields() {
    }

    /** The problem detail for the first invalid field, or empty when all are valid. */
    public static Optional<String> problem(String dbmsId, String host, String port, String dbName, String user) {
        if (!(DbmsRegistry.findById(dbmsId).orElse(null) instanceof ServerBasedDbms)) {
            return Optional.of("unknown dbmsId");
        }
        if (trimmed(host) == null) {
            return Optional.of("host is required");
        }
        if (!isValidPort(trimmed(port))) {
            return Optional.of("port must be a number between 1 and 65535");
        }
        if (trimmed(dbName) == null) {
            return Optional.of("dbName is required");
        }
        if (trimmed(user) == null) {
            return Optional.of("user is required");
        }
        return Optional.empty();
    }

    /** The value without surrounding blanks, or null when it is null or blank. */
    public static String trimmed(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private static boolean isValidPort(String port) {
        // at most five digits, so parsing cannot overflow
        if (port == null || !port.matches("\\d{1,5}")) {
            return false;
        }
        int value = Integer.parseInt(port);
        return value >= MIN_PORT && value <= MAX_PORT;
    }
}
