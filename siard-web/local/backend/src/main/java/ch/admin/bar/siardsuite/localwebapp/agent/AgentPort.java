package ch.admin.bar.siardsuite.localwebapp.agent;

import io.quarkus.vertx.http.HttpServer;
import jakarta.enterprise.context.ApplicationScoped;
import jakarta.inject.Inject;
import org.eclipse.microprofile.config.inject.ConfigProperty;

/**
 * The port the HTTP server actually listens on (design D3); with {@code quarkus.http.port=0}
 * only the server knows it.
 */
@ApplicationScoped
public class AgentPort {

    @Inject
    HttpServer httpServer;

    @ConfigProperty(name = "quarkus.http.port")
    int configuredPort;

    public int get() {
        int port = httpServer.getPort();
        // a dev-mode live reload keeps the running server but leaves the new start's port unset (-1);
        // dev mode uses a fixed port, so the configured one is the one still listening
        return port > 0 ? port : configuredPort;
    }
}
