package ch.admin.bar.siardsuite.webcore.archive;

import ch.admin.bar.siard2.api.MetaView;

import java.time.LocalDate;
import java.util.Calendar;

/** Metadata values as the browse pages show them, shared by the browse API and the metadata search. */
final class MetadataValues {

    private MetadataValues() {
    }

    /** siard-api reports a view's missing number of records (early SIARD files) as -1. */
    static Long rows(MetaView mv) {
        return mv.getRows() < 0 ? null : mv.getRows();
    }

    /** siard-api reports a missing cardinality (not an array) as -1. */
    static Integer cardinality(int cardinality) {
        return cardinality < 0 ? null : cardinality;
    }

    static LocalDate toLocalDate(Calendar calendar) {
        return calendar == null ? null : LocalDate.ofInstant(calendar.toInstant(), calendar.getTimeZone().toZoneId());
    }
}
