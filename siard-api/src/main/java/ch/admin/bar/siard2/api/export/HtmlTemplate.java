package ch.admin.bar.siard2.api.export;


/**
 * HTML template generator for table exports.
 * Provides static methods to generate consistent HTML structure.
 */
class HtmlTemplate {

    private static final String DOCUMENT_START_TEMPLATE = """
            <!DOCTYPE html>
            <html lang="en">
              <head>
                <title>%s</title>
                <meta charset="utf-8" />
              </head>
              <body>
                <h1>%s</h1>
                <p>%s</p>
                <table>
            """;

    private static final String DOCUMENT_END_TEMPLATE = """
                </table>
              </body>
            </html>
            """;

    private HtmlTemplate() {
        // Utility class - prevent instantiation
    }

    /**
     * Escape text from the archive for HTML element content and quoted attribute values.
     *
     * @param text the text, may be null
     * @return the escaped text, empty for null
     */
    static String escape(String text) {
        if (text == null) {
            return "";
        }
        return text.replace("&", "&amp;")
                   .replace("<", "&lt;")
                   .replace(">", "&gt;")
                   .replace("\"", "&quot;")
                   .replace("'", "&#39;");
    }

    /**
     * Generate the HTML document start including head and table opening.
     *
     * @param title       the document title
     * @param tableName   the table name to display
     * @param description the table description
     * @return formatted HTML document start
     */
    static String documentStart(String title, String tableName, String description) {
        return String.format(DOCUMENT_START_TEMPLATE,
                             escape(title),
                             escape(tableName),
                             escape(description));
    }

    /**
     * Generate the HTML document end.
     *
     * @return HTML document closing tags
     */
    static String documentEnd() {
        return DOCUMENT_END_TEMPLATE;
    }

    /**
     * Generate a table header cell.
     *
     * @param columnName the column name
     * @return formatted HTML th element
     */
    static String tableHeader(String columnName) {
        return "<th>" + escape(columnName) + "</th>\n";
    }

    /**
     * Generate a table data cell.
     *
     * @param content the cell content (already escaped if needed)
     * @return formatted HTML td element
     */
    static String tableCell(String content) {
        return "<td>" + content + "</td>\n";
    }

    /**
     * Generate a table row start tag.
     *
     * @return HTML tr opening tag
     */
    static String rowStart() {
        return "<tr>\n";
    }

    /**
     * Generate a table row end tag.
     *
     * @return HTML tr closing tag
     */
    static String rowEnd() {
        return "</tr>\n";
    }

    /**
     * Generate an HTML link element.
     *
     * @param href the link URL
     * @param text the link text
     * @return formatted HTML a element
     */
    static String link(String href, String text) {
        return String.format("<a href=\"%s\">%s</a>", escape(href), escape(text));
    }

    /**
     * Generate an HTML definition list start.
     *
     * @return HTML dl opening tag
     */
    static String definitionListStart() {
        return "<dl>\n";
    }

    /**
     * Generate an HTML definition list end.
     *
     * @return HTML dl closing tag
     */
    static String definitionListEnd() {
        return "</dl>\n";
    }

    /**
     * Generate an HTML definition term.
     *
     * @param term the term text
     * @return formatted HTML dt element
     */
    static String definitionTerm(String term) {
        return "<dt>" + escape(term) + "</dt>\n";
    }

    /**
     * Generate an HTML definition description.
     *
     * @param description the description content (already escaped if needed)
     * @return formatted HTML dd element
     */
    static String definitionDescription(String description) {
        return "<dd>" + description + "</dd>\n";
    }

    /**
     * Generate an HTML ordered list start.
     *
     * @return HTML ol opening tag
     */
    static String orderedListStart() {
        return "<ol>\n";
    }

    /**
     * Generate an HTML ordered list end.
     *
     * @return HTML ol closing tag
     */
    static String orderedListEnd() {
        return "</ol>\n";
    }

    /**
     * Generate an HTML list item.
     *
     * @param content the item content (already escaped if needed)
     * @return formatted HTML li element
     */
    static String listItem(String content) {
        return "<li>" + content + "</li>\n";
    }
}
