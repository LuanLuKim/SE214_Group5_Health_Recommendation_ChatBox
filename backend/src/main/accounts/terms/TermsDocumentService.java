package accounts.terms;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.util.List;
import java.util.regex.Pattern;
import org.springframework.core.io.Resource;
import org.springframework.core.io.ResourceLoader;
import org.springframework.stereotype.Service;
import accounts.config.AccountsProperties;
import accounts.terms.TermsDocument.TermsSection;

@Service
public class TermsDocumentService {
  private static final Pattern VERSION_PATTERN =
      Pattern.compile("[A-Za-z0-9][A-Za-z0-9._-]{0,39}");

  private final TermsDocument currentDocument;

  public TermsDocumentService(
      AccountsProperties properties, ResourceLoader resourceLoader, ObjectMapper objectMapper) {
    String version = properties.termsVersion();
    if (version == null || !VERSION_PATTERN.matcher(version).matches()) {
      throw new IllegalStateException("TERMS_VERSION must be a non-empty version identifier.");
    }

    Resource resource = resourceLoader.getResource("classpath:terms/" + version + ".json");
    if (!resource.exists()) {
      throw new IllegalStateException(
          "No terms document exists for configured TERMS_VERSION '" + version + "'.");
    }

    try (var input = resource.getInputStream()) {
      currentDocument = objectMapper.readValue(input, TermsDocument.class);
    } catch (IOException exception) {
      throw new IllegalStateException(
          "Could not load terms document for configured TERMS_VERSION '" + version + "'.",
          exception);
    }

    validateDocument(version, currentDocument);
  }

  public TermsDocument current() {
    return currentDocument;
  }

  private static void validateDocument(String version, TermsDocument document) {
    if (document == null) {
      throw new IllegalStateException(
          "Terms document for configured TERMS_VERSION '" + version + "' is empty.");
    }
    List<TermsSection> sections = document.sections();
    if (!version.equals(document.version())
        || document.effectiveDate() == null
        || isBlank(document.title())
        || isBlank(document.notice())
        || sections == null
        || sections.isEmpty()
        || sections.stream()
            .anyMatch(section -> section == null
                || isBlank(section.heading())
                || isBlank(section.content()))) {
      throw new IllegalStateException(
          "Terms document for configured TERMS_VERSION '" + version + "' is incomplete or mismatched.");
    }
  }

  private static boolean isBlank(String value) {
    return value == null || value.isBlank();
  }
}
