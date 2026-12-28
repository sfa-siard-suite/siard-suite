package ch.admin.bar.siardsuite.localwebapp.archiving;

import java.io.IOException;
import java.sql.SQLException;
import java.util.Set;
import java.util.function.Predicate;

/** Why an archive run failed (design D13), as sent in its {@code failed} state. */
final class ArchiveRunProblem {

    static final String CONNECTION_LOST = "connection-lost";
    static final String ACCESS_DENIED = "access-denied";
    static final String DISK_FULL = "disk-full";
    static final String TARGET_NOT_WRITABLE = "target-not-writable";
    static final String LOB_FOLDER_NOT_WRITABLE = "lob-folder-not-writable";
    static final String OTHER = "other";

    private static final String CONNECTION_STATE_CLASS = "08";
    // PostgreSQL and DB2
    private static final String INSUFFICIENT_PRIVILEGE = "42501";
    // MySQL: database, table, column; MS SQL Server: object, column; Oracle: insufficient privileges, and "table or
    // view does not exist", which it answers for a table that the user may not read
    private static final Set<Integer> ACCESS_DENIED_CODES = Set.of(1044, 1142, 1143, 229, 230, 1031, 942);

    private ArchiveRunProblem() {
    }

    /**
     * Classifies a failure by its cause chain and by the state of the connection and the files, never by messages:
     * they depend on the driver and the system's language.
     *
     * @param files the run's files, before they are deleted: deleting them frees space
     */
    static String of(Throwable failure, boolean connectionWorks, ArchiveFiles files) {
        if (!connectionWorks || anySqlCause(failure, ArchiveRunProblem::connectionError)) {
            return CONNECTION_LOST;
        }
        if (anySqlCause(failure, ArchiveRunProblem::accessDenied)) {
            return ACCESS_DENIED;
        }
        if (!anyCause(failure, IOException.class::isInstance) || anySqlCause(failure, sql -> true)) {
            return OTHER;
        }
        return files.isDiskNearlyFull() ? DISK_FULL : files.notWritable(failure).orElse(OTHER);
    }

    private static boolean connectionError(SQLException failure) {
        return failure.getSQLState() != null && failure.getSQLState().startsWith(CONNECTION_STATE_CLASS);
    }

    private static boolean accessDenied(SQLException failure) {
        return INSUFFICIENT_PRIVILEGE.equals(failure.getSQLState())
                || ACCESS_DENIED_CODES.contains(failure.getErrorCode());
    }

    private static boolean anySqlCause(Throwable failure, Predicate<SQLException> matching) {
        return anyCause(failure, cause -> cause instanceof SQLException sql && matching.test(sql));
    }

    private static boolean anyCause(Throwable failure, Predicate<Throwable> matching) {
        for (Throwable cause = failure; cause != null; cause = cause.getCause() == cause ? null : cause.getCause()) {
            if (matching.test(cause)) {
                return true;
            }
        }
        return false;
    }
}
