package ch.admin.bar.siardsuite.localwebapp.preview;

import java.net.ConnectException;
import java.net.NoRouteToHostException;
import java.net.SocketTimeoutException;
import java.net.UnknownHostException;
import java.sql.SQLException;
import java.util.Set;
import java.util.function.Predicate;

/** Why a preview failed, as sent in its {@code failed} event. */
public final class PreviewProblem {

    public static final String WRONG_CREDENTIALS = "wrong-credentials";
    public static final String UNKNOWN_HOST = "unknown-host";
    public static final String UNREACHABLE = "unreachable";
    public static final String OTHER = "other";

    // SQLState 28000 (standard), 28P01 (PostgreSQL); vendor codes of MySQL, MS SQL Server, Oracle and DB2
    private static final Set<String> CREDENTIAL_STATES = Set.of("28000", "28P01");
    private static final int MYSQL_ACCESS_DENIED = 1045;
    private static final int MSSQL_LOGIN_FAILED = 18456;
    private static final int ORACLE_INVALID_LOGON = 1017;
    // comes with SQLState 08001, so it must win over the unreachable rule
    private static final int DB2_SECURITY_FAILURE = -30082;

    private PreviewProblem() {
    }

    /** Classifies a failure of connecting or loading by its cause chain (design D6). */
    static String of(Throwable failure) {
        // a driver reports an unresolvable host as a connection error (class 08) too, so it goes first
        if (anyCause(failure, UnknownHostException.class::isInstance)) {
            return UNKNOWN_HOST;
        }
        if (anyCause(failure, PreviewProblem::rejectedLogin)) {
            return WRONG_CREDENTIALS;
        }
        if (anyCause(failure, cause -> cause instanceof ConnectException
                || cause instanceof NoRouteToHostException
                || cause instanceof SocketTimeoutException
                || (cause instanceof SQLException sql && sql.getSQLState() != null
                && sql.getSQLState().startsWith("08")))) {
            return UNREACHABLE;
        }
        return OTHER;
    }

    /** The SQLState of the first SQL exception in the chain, for the log; null if there is none. */
    public static String sqlState(Throwable failure) {
        for (Throwable cause = failure; cause != null; cause = cause.getCause() == cause ? null : cause.getCause()) {
            if (cause instanceof SQLException sql && sql.getSQLState() != null) {
                return sql.getSQLState();
            }
        }
        return null;
    }

    private static boolean rejectedLogin(Throwable cause) {
        return cause instanceof SQLException sql
                && (CREDENTIAL_STATES.contains(sql.getSQLState())
                || sql.getErrorCode() == MYSQL_ACCESS_DENIED
                || sql.getErrorCode() == MSSQL_LOGIN_FAILED
                || sql.getErrorCode() == ORACLE_INVALID_LOGON
                || sql.getErrorCode() == DB2_SECURITY_FAILURE);
    }

    /** Whether the failure or one of its causes matches. */
    public static boolean anyCause(Throwable failure, Predicate<Throwable> matching) {
        for (Throwable cause = failure; cause != null; cause = cause.getCause() == cause ? null : cause.getCause()) {
            if (matching.test(cause)) {
                return true;
            }
        }
        return false;
    }
}
