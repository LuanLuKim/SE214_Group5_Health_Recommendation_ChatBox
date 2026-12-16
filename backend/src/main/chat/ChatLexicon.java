package chat;

import java.text.Normalizer;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;
import safety.api.SafetyFacts;

/** Extracts shared M1 fact IDs using Unicode-aware word boundaries. */
final class ChatLexicon {

  private final Map<Pattern, String> compiledKeywords;

  private ChatLexicon(Map<Pattern, String> compiledKeywords) {
    this.compiledKeywords = compiledKeywords;
  }

  static ChatLexicon loadDefault() {
    Map<Pattern, String> compiled = new LinkedHashMap<>();
    SafetyFacts.configured().keywords().forEach((keyword, id) -> {
      Pattern pattern =
          Pattern.compile("(?<![\\p{L}\\p{N}_])" + Pattern.quote(keyword) + "(?![\\p{L}\\p{N}_])");
      if (id.equals("unspecified_pain")) {
        pattern = Pattern.compile(pattern.pattern() + "(?=\\s*(?:[.,;:!?…]|$))");
      }
      compiled.put(pattern, id);
    });
    return new ChatLexicon(compiled);
  }

  static String normalize(String text) {
    if (text == null) {
      return "";
    }
    String nfc = Normalizer.normalize(text.trim(), Normalizer.Form.NFC);
    return nfc.replaceAll("(?U)\\s+", " ").strip();
  }

  Set<String> extractFacts(String normalizedText) {
    if (normalizedText == null || normalizedText.isBlank()) {
      return Set.of();
    }
    String lower = normalize(normalizedText).toLowerCase(Locale.ROOT);
    Set<String> facts = new LinkedHashSet<>();
    for (Map.Entry<Pattern, String> entry : compiledKeywords.entrySet()) {
      if (entry.getKey().matcher(lower).find()) {
        facts.add(entry.getValue());
      }
    }
    return facts;
  }
}
