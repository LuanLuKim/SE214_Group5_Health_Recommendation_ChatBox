package safety.api;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.text.Normalizer;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/** Shared vocabulary for chat extraction and rule authoring, not a source of clinical rules. */
public final class SafetyFacts {
  private static final Path DEFAULT_PATH = Path.of("config", "safety_facts.json");
  private static final Pattern ID = Pattern.compile("[a-z][a-z0-9_]*");

  private final Set<String> ids;
  private final Map<String, String> keywords;

  private final Map<String, Set<String>> qualifiers;

  private SafetyFacts(Set<String> ids, Map<String, String> keywords, Map<String, Set<String>> qualifiers) {
    qualifiers.replaceAll((base, children) -> Set.copyOf(children));
    this.qualifiers = Map.copyOf(qualifiers);
    this.ids = Set.copyOf(ids);
    this.keywords = Collections.unmodifiableMap(keywords);
  }

  public static SafetyFacts configured() {
    return Configured.INSTANCE;
  }

  private static final class Configured {
    private static final SafetyFacts INSTANCE = load(configuredPath());
  }

  private static Path configuredPath() {
    String configured = System.getenv("SAFETY_FACTS_PATH");
    if (configured != null && !configured.isBlank()) return Path.of(configured);
    // Maven and local backend launches can use backend/ as the working directory.
    if (!Files.exists(DEFAULT_PATH) && Files.isDirectory(Path.of("src", "main"))) {
      return Path.of("..").resolve(DEFAULT_PATH);
    }
    return DEFAULT_PATH;
  }

  public static SafetyFacts load(Path path) {
    try (var input = Files.newInputStream(path)) {
      JsonNode root = new ObjectMapper().readTree(input);
      if (root == null || !root.isArray() || root.isEmpty()) throw invalid(path);
      Set<String> ids = new LinkedHashSet<>();
      Map<String, String> keywords = new LinkedHashMap<>();
      Map<String, Set<String>> qualifiers = new LinkedHashMap<>();
      for (JsonNode item : root) {
        String id = item.path("id").asText("");
        JsonNode terms = item.path("keywords");
        if (!ID.matcher(id).matches() || !ids.add(id) || !terms.isArray()) throw invalid(path);
        if (item.has("qualifies")) {
          String base = item.get("qualifies").asText("");
          qualifiers.computeIfAbsent(base, key -> new LinkedHashSet<>()).add(id);
        }
        for (JsonNode term : terms) {
          if (!term.isTextual()) throw invalid(path);
          String keyword = Normalizer.normalize(term.textValue(), Normalizer.Form.NFC)
              .strip().replaceAll("(?U)\\s+", " ").toLowerCase(Locale.ROOT);
          if (keyword.isEmpty() || keywords.putIfAbsent(keyword, id) != null) throw invalid(path);
        }
      }
      if (!ids.containsAll(qualifiers.keySet())
          || qualifiers.values().stream().anyMatch(children -> !Collections.disjoint(children, qualifiers.keySet()))) {
        throw invalid(path);
      }
      return new SafetyFacts(ids, keywords, qualifiers);
    } catch (IOException ex) {
      throw new IllegalStateException("Cannot read safety fact vocabulary: " + path, ex);
    }
  }

  public boolean contains(String id) {
    return ids.contains(id);
  }

  public Map<String, Set<String>> qualifiers() {
    return qualifiers;
  }

  public Map<String, String> keywords() {
    return keywords;
  }

  private static IllegalStateException invalid(Path path) {
    return new IllegalStateException("Invalid safety fact vocabulary: " + path);
  }
}