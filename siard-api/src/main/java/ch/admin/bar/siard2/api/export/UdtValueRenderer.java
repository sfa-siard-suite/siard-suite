package ch.admin.bar.siard2.api.export;

import ch.admin.bar.siard2.api.MetaField;
import ch.admin.bar.siard2.api.MetaType;
import ch.admin.bar.siard2.api.MetaValue;
import ch.admin.bar.siard2.api.Value;
import ch.admin.bar.siard2.api.generated.CategoryType;
import lombok.SneakyThrows;

import java.io.IOException;
import java.util.ArrayList;
import java.util.List;

/**
 * Renderer for User Defined Type (UDT) values.
 * Renders UDT values as HTML definition lists with field names and values.
 */
class UdtValueRenderer implements ValueRenderer {

    @SneakyThrows
    @Override
    public boolean canRender(Value value) {
        MetaValue metaValue = value.getMetaValue();
        MetaType metaType = metaValue.getMetaType();
        return metaType != null && metaType.getCategoryType() == CategoryType.UDT;
    }

    @SneakyThrows
    @Override
    public String render(Value value, ValueRenderingContext context) {
        if (value.isNull()) return "";
        List<String> attributeValues = renderAttributes(value, context);
        if (attributeValues.stream().allMatch(String::isBlank)) return "";

        MetaValue mv = value.getMetaValue();
        StringBuilder sb = new StringBuilder();
        sb.append(HtmlTemplate.definitionListStart());

        for (int i = 0; i < attributeValues.size(); i++) {
            MetaField mf = mv.getMetaField(i);
            sb.append(HtmlTemplate.definitionTerm(mf.getName()));
            sb.append(HtmlTemplate.definitionDescription(attributeValues.get(i)));
        }

        sb.append(HtmlTemplate.definitionListEnd());
        return sb.toString();
    }

    // each attribute once: rendering a LOB copies its file, and a second copy fails because the file exists
    private static List<String> renderAttributes(Value value, ValueRenderingContext context) throws IOException {
        List<String> attributeValues = new ArrayList<>();
        for (int i = 0; i < value.getAttributes(); i++) {
            attributeValues.add(context.rendererRegistry()
                                       .render(value.getAttribute(i), context));
        }
        return attributeValues;
    }

    @Override
    public int getPriority() {
        return 80; // High priority - UDTs should be handled before arrays
    }
}
