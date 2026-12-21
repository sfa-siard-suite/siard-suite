package ch.admin.bar.siardsuite.localwebapp.support;

import java.util.Map;

import io.quarkus.test.junit.QuarkusTestProfile;

/** A lock timeout of one second, so a request waiting for a busy archive gives up quickly. */
public class ShortLockTimeoutProfile implements QuarkusTestProfile {

    @Override
    public Map<String, String> getConfigOverrides() {
        return Map.of("siard.archives.lock-timeout", "PT1S");
    }
}
