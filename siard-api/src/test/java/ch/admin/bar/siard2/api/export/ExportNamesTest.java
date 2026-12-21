package ch.admin.bar.siard2.api.export;

import org.junit.jupiter.api.Test;

import java.nio.file.Path;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Spec archive-html-export, "File names valid on every platform". */
class ExportNamesTest {

    @Test
    void forbiddenCharacters() {
        assertEquals("a_b_", ExportNames.safe("a:b?"));
        assertEquals("a_b_c_d_e_f_g", ExportNames.safe("a<b>c\"d|e*f\tg"));
    }

    @Test
    void trailingDotsAndSpaces() {
        assertEquals("name", ExportNames.safe("name. ."));
        assertEquals("_", ExportNames.safe(" "));
        assertEquals("_", ExportNames.safe(""));
    }

    @Test
    void reservedWindowsNames() {
        assertEquals("CON_", ExportNames.safe("CON"));
        assertEquals("nul_", ExportNames.safe("nul"));
        assertEquals("COM1_.txt", ExportNames.safe("COM1.txt"));
        assertEquals("CONSOLE", ExportNames.safe("CONSOLE"));
    }

    @Test
    void clashingNamesGetSuffixesInOrder() {
        assertEquals(List.of("CON_", "x_y", "x_y_2"), ExportNames.unique(List.of("CON", "x/y", "x_y")));
        assertEquals(List.of("Customer", "CUSTOMER_2"), ExportNames.unique(List.of("Customer", "CUSTOMER")));
        assertEquals(List.of("a_2", "a", "A_3"), ExportNames.unique(List.of("a_2", "a", "A")));
    }

    @Test
    void namesCannotLeaveTheTarget() {
        assertEquals("_", ExportNames.safe("."));
        assertEquals("__", ExportNames.safe(".."));
        Path target = Path.of("target").toAbsolutePath();
        for (String name : List.of("..", ".", "../../evil", "..\\evil", "/abs", "C:\\x")) {
            Path resolved = target.resolve(ExportNames.safe(name)).resolve(ExportNames.safe(name)).normalize();
            assertTrue(resolved.startsWith(target) && !resolved.equals(target), name + " -> " + resolved);
        }
    }
}
