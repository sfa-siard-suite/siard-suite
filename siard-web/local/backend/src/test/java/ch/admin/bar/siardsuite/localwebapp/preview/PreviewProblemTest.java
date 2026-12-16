package ch.admin.bar.siardsuite.localwebapp.preview;

import org.junit.jupiter.api.Test;

import java.io.IOException;
import java.net.ConnectException;
import java.net.SocketTimeoutException;
import java.net.UnknownHostException;
import java.sql.SQLException;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNull;

/** Design D6: the cause chain decides the problem a failed preview reports. */
class PreviewProblemTest {

    @Test
    void unknownHostWinsOverItsConnectionErrorState() {
        SQLException failure = new SQLException("connect failed", "08001", new UnknownHostException("x.invalid"));
        assertEquals(PreviewProblem.UNKNOWN_HOST, PreviewProblem.of(failure));
    }

    @Test
    void rejectedLogins() {
        assertEquals(PreviewProblem.WRONG_CREDENTIALS, PreviewProblem.of(new SQLException("pg", "28P01")));
        assertEquals(PreviewProblem.WRONG_CREDENTIALS, PreviewProblem.of(new SQLException("std", "28000")));
        assertEquals(PreviewProblem.WRONG_CREDENTIALS, PreviewProblem.of(new SQLException("mysql", "HY000", 1045)));
        assertEquals(PreviewProblem.WRONG_CREDENTIALS, PreviewProblem.of(new SQLException("mssql", "S0001", 18456)));
        assertEquals(PreviewProblem.WRONG_CREDENTIALS, PreviewProblem.of(new SQLException("oracle", "72000", 1017)));
        assertEquals(PreviewProblem.WRONG_CREDENTIALS, PreviewProblem.of(new SQLException("db2", "08001", -30082)));
    }

    @Test
    void unreachable() {
        assertEquals(PreviewProblem.UNREACHABLE,
                PreviewProblem.of(new SQLException("refused", "08001", new ConnectException("refused"))));
        assertEquals(PreviewProblem.UNREACHABLE, PreviewProblem.of(new SQLException("lost", "08006")));
        assertEquals(PreviewProblem.UNREACHABLE, PreviewProblem.of(new IOException(new SocketTimeoutException())));
    }

    @Test
    void anythingElseIsOther() {
        assertEquals(PreviewProblem.OTHER, PreviewProblem.of(new SQLException("syntax", "42601")));
        assertEquals(PreviewProblem.OTHER, PreviewProblem.of(new IOException("disk full")));
    }

    @Test
    void sqlStateOfTheChain() {
        assertEquals("28P01", PreviewProblem.sqlState(new IOException(new SQLException("pg", "28P01"))));
        assertNull(PreviewProblem.sqlState(new IOException("disk full")));
    }
}
