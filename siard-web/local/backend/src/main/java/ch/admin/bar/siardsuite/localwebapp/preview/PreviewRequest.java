package ch.admin.bar.siardsuite.localwebapp.preview;

import ch.admin.bar.siardsuite.localwebapp.database.ConnectionFields;
import ch.admin.bar.siardsuite.localwebapp.database.DbmsConnectionData;
import ch.admin.bar.siardsuite.localwebapp.database.DbmsRegistry;
import ch.admin.bar.siardsuite.localwebapp.database.ServerBasedDbms;
import ch.admin.bar.siardsuite.localwebapp.database.ServerBasedDbmsConnectionProperties;
import org.eclipse.microprofile.openapi.annotations.media.Schema;

import java.util.Optional;

/**
 * Request body of {@code POST /api/database-previews}: the fields of the connection details form
 * and the password, which the agent uses only to open the connection (spec "Passwords are never
 * stored").
 */
@Schema(description = "The database to preview")
public record PreviewRequest(
        @Schema(required = true, description = "Identifier of a server-based DBMS of GET /api/dbms") String dbmsId,
        @Schema(required = true) String host,
        @Schema(required = true) String port,
        @Schema(required = true) String dbName,
        @Schema(required = true) String user,
        String options,
        @Schema(required = true, description = "Used only to connect; never stored, logged or returned")
        String password) {

    /** The problem detail for the first invalid field, or empty when the request is valid. */
    Optional<String> problem() {
        return ConnectionFields.problem(dbmsId, host, port, dbName, user)
                // not trimmed: blanks can be part of a password; required as in the desktop
                .or(() -> password == null || password.isEmpty()
                        ? Optional.of("password is required") : Optional.empty());
    }

    /** Only for a request without {@link #problem()}. */
    DbmsConnectionData connectionData() {
        ServerBasedDbms dbms = (ServerBasedDbms) DbmsRegistry.findById(dbmsId).orElseThrow();
        return DbmsConnectionData.of(dbms, new ServerBasedDbmsConnectionProperties(
                host.trim(),
                port.trim(),
                dbName.trim(),
                user.trim(),
                password,
                Optional.ofNullable(ConnectionFields.trimmed(options))));
    }

    // never render the password
    @Override
    public String toString() {
        return "PreviewRequest[dbmsId=" + dbmsId + ", host=" + host + ", port=" + port + ", dbName=" + dbName
                + ", user=" + user + ", options=" + options + ", password=***]";
    }
}
