package ch.admin.bar.siardsuite.localwebapp.settings;

import java.util.Optional;

/** The agent's persisted user settings. Failures throw {@link SettingsStoreException}. */
public interface SettingsStore {

    /** The stored interface language code, if one was chosen. */
    Optional<String> language();

    /** Replaces the stored interface language; the caller has validated the code. */
    void setLanguage(String language);
}
