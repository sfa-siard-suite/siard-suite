package ch.admin.bar.siard2.api.export;

import ch.admin.bar.siard2.api.Value;
import lombok.SneakyThrows;

/**
 * Renderer for LOB (Large Object) values that have associated file names.
 * Handles both internal and external LOBs by delegating to the LobFileHandler.
 */
class LobValueRenderer implements ValueRenderer {

    @SneakyThrows
    @Override
    public boolean canRender(Value value) {
        return value.getFilename() != null;
    }

    @SneakyThrows
    @Override
    public String render(Value value, ValueRenderingContext context) {
        String fileName = value.getFilename();
        String link = context.lobFileHandler()
                             .processLobFile(value, fileName);
        // a LOB stored outside the archive is only named, never read or linked (design D4)
        return link == null ? HtmlTemplate.escape(fileName) : HtmlTemplate.link(link, fileName);
    }

    @Override
    public int getPriority() {
        return 100; // High priority - LOBs should be handled before other checks
    }
}
