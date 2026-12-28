package ch.admin.bar.siardsuite.localwebapp.preview;

import ch.admin.bar.siard2.api.Archive;
import ch.admin.bar.siard2.api.MetaData;
import ch.admin.bar.siard2.api.Table;
import ch.admin.bar.siard2.api.primary.ArchiveImpl;

import java.io.IOException;
import java.lang.reflect.Proxy;
import java.nio.file.Path;
import java.sql.Connection;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;

/** Archives and connections as a database preview leaves them, without a database. */
public final class PreviewFixtures {

    private PreviewFixtures() {
    }

    /** Writes schema {@code public} with table {@code customer(id, name)}, a view and no table data. */
    public static void writeStructure(Path file) throws IOException {
        Archive archive = ArchiveImpl.newInstance();
        archive.create(file.toFile());
        archive.getMetaData().setDbName("shop");
        // MetaDataFromDb sets these placeholders too; the metadata XML is invalid without them
        archive.getMetaData().setDataOwner(MetaData.sPLACE_HOLDER);
        archive.getMetaData().setDataOriginTimespan(MetaData.sPLACE_HOLDER);
        Table table = archive.createSchema("public").createTable("customer");
        table.getMetaTable().createMetaColumn("id").setType("INTEGER");
        table.getMetaTable().createMetaColumn("name").setType("VARCHAR(100)");
        table.getParentSchema().getMetaSchema().createMetaView("active_customer")
                .createMetaColumn("id").setType("INTEGER");
        archive.close();
    }

    /** Waits until the preview reaches a final state and returns it. */
    public static PreviewState awaitFinal(Preview preview) throws Exception {
        CompletableFuture<PreviewState> done = new CompletableFuture<>();
        preview.subscribe(state -> {
            if (state.isFinal()) {
                done.complete(state);
            }
        });
        return done.get(60, TimeUnit.SECONDS);
    }

    /** A connection that only records whether it was closed; it works until then. */
    public static Connection connection(AtomicBoolean closed) {
        return (Connection) Proxy.newProxyInstance(
                Connection.class.getClassLoader(),
                new Class<?>[]{Connection.class},
                (proxy, method, args) -> switch (method.getName()) {
                    case "close" -> {
                        closed.set(true);
                        yield null;
                    }
                    case "isClosed" -> closed.get();
                    case "isValid" -> !closed.get();
                    case "rollback" -> null;
                    case "hashCode" -> System.identityHashCode(proxy);
                    case "equals" -> proxy == args[0];
                    case "toString" -> "FakeConnection";
                    default -> throw new UnsupportedOperationException(method.getName());
                });
    }
}
