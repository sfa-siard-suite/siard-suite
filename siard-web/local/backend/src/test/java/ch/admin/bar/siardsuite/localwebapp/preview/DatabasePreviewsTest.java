package ch.admin.bar.siardsuite.localwebapp.preview;

import ch.admin.bar.siardsuite.localwebapp.database.DbmsConnectionData;
import ch.admin.bar.siardsuite.localwebapp.web.LocalScopeResolver;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveId;
import ch.admin.bar.siardsuite.webcore.archive.ArchiveRegistry;
import ch.enterag.utils.background.Progress;
import io.quarkus.test.junit.QuarkusMock;
import io.quarkus.test.junit.QuarkusTest;
import jakarta.inject.Inject;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.function.Consumer;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertInstanceOf;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Spec "Start a database preview", scenario "A new preview replaces the earlier one", with a fake loader. */
@QuarkusTest
class DatabasePreviewsTest {

    private static final PreviewRequest REQUEST =
            new PreviewRequest("postgresql", "localhost", "5432", "shop", "admin", null, "secret");

    @Inject
    DatabasePreviews previews;

    @Inject
    ArchiveRegistry registry;

    @Inject
    LocalScopeResolver scopes;

    @TempDir
    Path dir;

    private final List<Path> files = new ArrayList<>();
    private final List<AtomicBoolean> closed = new ArrayList<>();
    private final List<Preview> started = new ArrayList<>();

    @BeforeEach
    void fakeLoader() {
        // QuarkusMock needs a subclass of the bean class
        QuarkusMock.installMockForType(new JdbcPreviewLoader() {
            @Override
            public Loaded load(DbmsConnectionData database, Progress progress, Consumer<Connection> connected)
                    throws IOException {
                Path file = dir.resolve("preview-" + files.size() + ".siard");
                PreviewFixtures.writeStructure(file);
                AtomicBoolean isClosed = new AtomicBoolean();
                files.add(file);
                closed.add(isClosed);
                Connection connection = PreviewFixtures.connection(isClosed);
                connected.accept(connection);
                return new Loaded(file, connection);
            }
        }, JdbcPreviewLoader.class);
    }

    @AfterEach
    void closeAll() {
        // the agent keeps one preview between tests; close it so the next test starts clean
        started.forEach(preview -> previews.delete(preview.id()));
        registry.closeAll();
    }

    @Test
    void newPreviewReplacesTheEarlierOne() throws Exception {
        Preview first = start();
        String firstArchive = awaitReady(first).archiveId();

        Preview second = start();
        awaitReady(second);

        assertTrue(registry.lastUsed(scopes.scope(), new ArchiveId(firstArchive)).isEmpty());
        assertTrue(closed.get(0).get());
        assertFalse(Files.exists(files.get(0)));
        assertTrue(previews.find(first.id()).isEmpty());
        assertFalse(closed.get(1).get());
    }

    private Preview start() {
        Preview preview = previews.start(REQUEST);
        started.add(preview);
        return preview;
    }

    private static PreviewState.Ready awaitReady(Preview preview) throws Exception {
        return assertInstanceOf(PreviewState.Ready.class, PreviewFixtures.awaitFinal(preview));
    }
}
