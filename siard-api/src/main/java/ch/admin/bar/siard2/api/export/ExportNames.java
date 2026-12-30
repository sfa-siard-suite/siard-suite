package ch.admin.bar.siard2.api.export;

import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Turns schema and table names into file and folder names that are valid on Windows, macOS and Linux (design D3).
 */
public final class ExportNames {

    private static final Pattern FORBIDDEN = Pattern.compile("[<>:\"/\\\\|?*\\x00-\\x1F\\x7F]");
    private static final Pattern RESERVED = Pattern.compile("(?i)CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9]");
    private static final Pattern TRAILING = Pattern.compile("[. ]+$");

    private ExportNames() {
    }

    /** A valid file name for {@code name}; different names may give the same result, see {@link #unique}. */
    public static String safe(String name) {
        String safe = FORBIDDEN.matcher(name).replaceAll("_");
        if (safe.chars().allMatch(c -> c == '.')) {
            // "." and ".." would point to this or the parent folder
            return "_".repeat(Math.max(1, safe.length()));
        }
        safe = TRAILING.matcher(safe).replaceAll("");
        if (safe.isEmpty()) {
            return "_";
        }
        int dot = safe.indexOf('.');
        String base = dot < 0 ? safe : safe.substring(0, dot);
        if (RESERVED.matcher(base).matches()) {
            safe = base + "_" + safe.substring(base.length());
        }
        return safe;
    }

    /**
     * Safe names for {@code names} in their order; a name equal to an earlier one, ignoring case, gets the
     * suffix {@code _2}, {@code _3}, …
     */
    public static List<String> unique(List<String> names) {
        Set<String> used = new HashSet<>();
        List<String> result = new ArrayList<>(names.size());
        for (String name : names) {
            String safe = safe(name);
            String candidate = safe;
            for (int n = 2; !used.add(candidate.toLowerCase(Locale.ROOT)); n++) {
                candidate = safe + "_" + n;
            }
            result.add(candidate);
        }
        return result;
    }
}
