package accounts.terms;

import java.time.LocalDate;
import java.util.List;

public record TermsDocument(
    String version,
    LocalDate effectiveDate,
    String title,
    List<TermsSection> sections,
    String notice) {
  public record TermsSection(String heading, String content) {}
}
