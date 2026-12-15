package ch.admin.bar.siardsuite.localwebapp.recent;

import java.util.ArrayList;
import org.junit.jupiter.api.AfterEach;
import ch.admin.bar.siardsuite.localwebapp.storage.AppDatabase;
import ch.admin.bar.siardsuite.localwebapp.support.MutableClock;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.file.Path;
import java.time.Duration;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** {@link SqliteRecentFileStore} against a temp-dir database. */
class SqliteRecentFileStoreTest {

    @TempDir
    Path tempDir;

    private final MutableClock clock = new MutableClock();

    // Windows cannot delete the temp folder while a database file in it is open
    private final List<AppDatabase> databases = new ArrayList<>();

    private AppDatabase database(Path file) {
        AppDatabase database = new AppDatabase(file);
        databases.add(database);
        return database;
    }

    @AfterEach
    void closeDatabases() {
        databases.forEach(AppDatabase::close);
    }
    private SqliteRecentFileStore store;

    @BeforeEach
    void setUp() {
        store = new SqliteRecentFileStore(database(tempDir.resolve("siard-suite.db")), clock);
    }

    @Test
    void entriesAreNewestFirstWithNameAndFolder() {
        Path one = tempDir.resolve("a").resolve("one.siard");
        Path two = tempDir.resolve("b").resolve("two.siard");
        store.record(one);
        clock.advance(Duration.ofSeconds(1));
        store.record(two);

        List<RecentFile> files = store.list();
        assertEquals(2, files.size());
        RecentFile first = files.get(0);
        assertEquals(two.toString(), first.path());
        assertEquals("two.siard", first.fileName());
        assertEquals(tempDir.resolve("b").toString(), first.folder());
        assertEquals(clock.instant(), first.openedAt());
        assertEquals(one.toString(), files.get(1).path());
    }

    @Test
    void reopeningUpdatesTheTimeWithoutADuplicate() {
        Path one = tempDir.resolve("one.siard");
        store.record(one);
        long id = store.list().get(0).id();
        clock.advance(Duration.ofSeconds(1));
        store.record(tempDir.resolve("two.siard"));
        clock.advance(Duration.ofSeconds(1));
        store.record(one);

        List<RecentFile> files = store.list();
        assertEquals(2, files.size());
        assertEquals(one.toString(), files.get(0).path());
        assertEquals(id, files.get(0).id(), "the id stays stable on reopen");
        assertTrue(files.get(0).openedAt().isAfter(files.get(1).openedAt()));
    }

    @Test
    void entriesSurviveReopeningTheDatabase() {
        Path one = tempDir.resolve("one.siard");
        store.record(one);

        // a new store on the same file stands for a restarted agent
        SqliteRecentFileStore restarted =
                new SqliteRecentFileStore(database(tempDir.resolve("siard-suite.db")), clock);

        assertEquals(List.of(one.toString()), restarted.list().stream().map(RecentFile::path).toList());
    }

    @Test
    void twelveEntriesAreKept() {
        for (int i = 0; i < 12; i++) {
            store.record(tempDir.resolve("file" + i + ".siard"));
        }
        assertEquals(12, store.list().size());
    }

    @Test
    void missingFilesAreStillListed() {
        // never created on disk
        store.record(tempDir.resolve("gone.siard"));
        assertEquals(1, store.list().size());
    }

    @Test
    void deleteKnownAndUnknownId() {
        store.record(tempDir.resolve("one.siard"));
        long id = store.list().get(0).id();

        assertFalse(store.delete(id + 1));
        assertTrue(store.delete(id));
        assertTrue(store.list().isEmpty());
        assertFalse(store.delete(id));
    }
}
