package ch.admin.bar.siard2.cmd.oracle.issues.jdbcoracle6;

import ch.admin.bar.siard2.api.Archive;
import ch.admin.bar.siard2.api.MetaParameter;
import ch.admin.bar.siard2.api.MetaSchema;
import ch.admin.bar.siard2.api.primary.ArchiveImpl;
import ch.admin.bar.siard2.cmd.SiardCliTest;
import ch.admin.bar.siard2.cmd.utils.OracleTestDb;
import ch.admin.bar.siard2.cmd.utils.SqlScripts;
import ch.admin.bar.siard2.cmd.utils.TestResourcesResolver;
import ch.admin.bar.siard2.cmd.utils.siard.SiardArchivesHandler;
import lombok.val;
import org.junit.jupiter.api.Assertions;
import org.junit.jupiter.api.Test;
import org.testcontainers.containers.OracleContainer;
import org.testcontainers.utility.MountableFile;

import java.io.IOException;
import java.sql.SQLException;
import java.util.List;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.junit.jupiter.api.extension.RegisterExtension;

// tests download of oracle db with a package/ an overloaded function
@Testcontainers
public class PackagesIT {

    @RegisterExtension
    public SiardArchivesHandler siardArchivesHandler = new SiardArchivesHandler();

    @Container
    public final OracleContainer db = OracleTestDb.newContainer()
            .withCopyFileToContainer(
                    MountableFile.forHostPath(TestResourcesResolver.resolve(SqlScripts.Oracle.PACKAGE)
                                                                   .toPath()),
                    "/container-entrypoint-initdb.d/00_create_package.sql");

    @Container
    public final OracleContainer emptyDb = OracleTestDb.newContainer()
            .withCopyFileToContainer(
                    MountableFile.forHostPath(TestResourcesResolver.resolve(SqlScripts.Oracle.CREATE_USER_WITH_ALL_PRIVILEGES)
                                                                   .toPath()),
                    "/container-entrypoint-initdb.d/00_create_user.sql");

    @Test
    public void download() throws IOException, SQLException, ClassNotFoundException {
        // given
        val siardArchive = siardArchivesHandler.prepareEmpty();

        // when
        var dbToSiard = SiardCliTest.execute("archive",
                "--overwrite",
                "--jdbc-url=" + db.getJdbcUrl(),
                "--user=" + "testuser",
                "--password=" + "testpassword",
                "--siard-file=" + siardArchive.getPathToArchiveFile());

        // then
        Assertions.assertEquals(0, dbToSiard.exitCode());

        Archive archive = ArchiveImpl.newInstance();
        archive.open(siardArchive.getPathToArchiveFile());
        try {
            MetaSchema schema = archive.getMetaData().getMetaSchema("TESTUSER");
            Assertions.assertEquals(List.of("P_LENGTH", "P_WIDTH"), parameterNames(schema, "STANDALONE_FUNC"));
            // packaged functions are archived without parameters: those of overloads would be mixed up
            Assertions.assertEquals(List.of(), parameterNames(schema, "CALCULATE_AREA"));
        } finally {
            archive.close();
        }
    }

    private static List<String> parameterNames(MetaSchema schema, String routine) {
        return schema.getMetaRoutine(routine).getMetaParameters().stream().map(MetaParameter::getName).toList();
    }
}
