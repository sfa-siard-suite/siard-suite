package ch.admin.bar.siard2.api.meta;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.util.AbstractList;
import java.util.Objects;
import java.util.RandomAccess;

/**
 * Read-only live view of a collection that the meta data keeps as a count and an indexed getter.
 * Creating the view is free and {@link #get(int)} costs one indexed lookup, so callers may call
 * a list accessor inside loops over records and cells.
 */
public final class IndexedList<T> extends AbstractList<T> implements RandomAccess {

    @FunctionalInterface
    public interface Count {
        int get() throws IOException;
    }

    @FunctionalInterface
    public interface Element<T> {
        T get(int index) throws IOException;
    }

    private final Count count;
    private final Element<T> element;

    public IndexedList(Count count, Element<T> element) {
        this.count = count;
        this.element = element;
    }

    @Override
    public T get(int index) {
        Objects.checkIndex(index, size());
        try {
            return element.get(index);
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }

    @Override
    public int size() {
        try {
            return count.get();
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
    }
}
