package chat;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import safety.api.SafetyFacts;

/**
 * Extracts shared M1 fact IDs scoped to current, affirmed mentions in Vietnamese chat clauses.
 * Mirrors M1's {@code fact_context.current_facts} so Java and Python produce identical fact sets.
 */
final class ChatLexicon {

  private static final Pattern COMBINING_MARKS = Pattern.compile("\\p{Mn}+");

  private static final Pattern BREAK =
      Pattern.compile(
          "[.,;:!?…\\n]+|\\b(?:nhưng|nhung|tuy nhiên|tuy nhien|mà|ma)\\b"
              + "|\\b(?:và|va) (?=(?:tôi|toi|đang|dang|hiện|hien|bây giờ|bay gio|vẫn|van|muốn hỏi|muon hoi)\\b)",
          Pattern.UNICODE_CHARACTER_CLASS);

  private static final Pattern HISTORY =
      Pattern.compile(
          "\\b(?:nam ngoai|truoc day|tien su|da tung|tung|hoi nho|nhieu nam truoc)\\b",
          Pattern.UNICODE_CHARACTER_CLASS);

  private static final Pattern PRESENT =
      Pattern.compile(
          "\\b(?:hien nay|hien tai|bay gio|luc nay|hom nay|hien dang|van con)\\b",
          Pattern.UNICODE_CHARACTER_CLASS);

  private static final Pattern NEGATION =
      Pattern.compile(
          "\\b(?:khong(?! (?:chi|biet|ro|chac)\\b)|chua|chang|phu nhan|da het)\\b",
          Pattern.UNICODE_CHARACTER_CLASS);

  // Suppressing a new mention needs less evidence than retracting a previous report.
  private static final Pattern CORRECTION =
      Pattern.compile(
          "\\b(?:da het|phu nhan|(?:khong|chang)(?: he)?(?: con)?(?: bi| co| thay| phai)?) $",
          Pattern.UNICODE_CHARACTER_CLASS);
  private static final Pattern PAST =
      Pattern.compile("\\bhom qua\\b", Pattern.UNICODE_CHARACTER_CLASS);
  // Remove hypothetical predicates before BREAK can split "nếu ... và tôi ...".
  // Preserve a preceding report and any new clause after punctuation or contrast.
  private static final Pattern HYPOTHETICAL =
      Pattern.compile("\\b(?:nếu|neu|giả sử|gia su)\\b[^.,;:!?…\\n]*?"
          + "(?=$|[.,;:!?…\\n]|\\b(?:nhưng|nhung|tuy nhiên|tuy nhien|mà|ma)\\b)",
          Pattern.UNICODE_CHARACTER_CLASS);
  // Start a fresh assertion at a coordinated predicate, retaining outer history/condition scope.
  private static final Pattern COORDINATOR =
      Pattern.compile("\\b(?:va|hay|hoac) (?:cung )?(?=khong |chang |chua |da het |phu nhan |lai )",
          Pattern.UNICODE_CHARACTER_CLASS);

  private static final Pattern EDUCATION =
      Pattern.compile(
          "\\b(?:(?:nghia )?la gi|la nhu the nao|la the nao|dinh nghia cua|tim hieu ve)\\b",
          Pattern.UNICODE_CHARACTER_CLASS);

  private static final Pattern PAIN_TIME =
      Pattern.compile(" (?:tu|hom|da|duoc|luc|sang|toi qua)\\b.*");
  // Time belongs to a vague symptom or its direct follow-up, not an unrelated sign.
  private static final Pattern START_TIME = Pattern.compile(
      "(?:bat dau )?tu (?:hom qua|hom nay|sang nay|toi qua|trua nay|chieu nay|[0-9]{1,2} gio)"
          + "(?: den (?:gio|nay))?");
  private static final Pattern AGE_COMMA = Pattern.compile(
      "\\b((?:tôi|toi) [0-9]{2,3} (?:tuổi|tuoi))(?:, *| (?:và|va) )(?=(?:bị |bi |đã |da |vẫn còn |van con )?(?:sốt|sot)\\b)", Pattern.UNICODE_CHARACTER_CLASS);
  private static final Pattern NO_SYMPTOMS = Pattern.compile("(?:(?:hien gio|hien tai|bay gio|hien) )?(?:toi )?khong co trieu chung(?: gi| nao)?");
  private static final Pattern PAIN_SITE = Pattern.compile(" (?:o )?(?:dau goi|co tay|co chan|ban tay|ban chan|canh tay|tay|chan|vai|lung|khuyu tay)(?: trai| phai)?(?= *(?:$|tu |hom |da |duoc |luc |sang |toi qua ))");
  private static final Set<String> EDUCATION_FACTS = Set.of(
      "general_hand_hygiene_question", "general_sleep_hygiene_question", "education_only");
  private static final Pattern SURGERY = Pattern.compile("\\b(?:phau thuat|sau mo|vet mo)\\b");
  private static final Pattern INTERNAL =
      Pattern.compile(
          " (?:o )?(?:trong (?:bung|o bung|noi tang|nao|long nguc)|noi tang)\\b",
          Pattern.UNICODE_CHARACTER_CLASS);

  private static final Pattern SENTENCE_SPLIT = Pattern.compile("[.;!?\\n]");

  private static final Pattern ALLERGY =
      Pattern.compile(
          "\\bdi ung (\\w+(?: \\w+){0,2}),? vua an \\1(?= (?:xong|thi|va|nen)\\b|,|$)",
          Pattern.UNICODE_CHARACTER_CLASS);

  private static final String ONSET = "(?:dot ngot|dot nhien|bong nhien) (?:(?:toi|anh ay|chi ay) )?(?:thay )?";
  private static final String SIDE = "(?:trai|phai)";

  private static final Map<String, String> VARIANTS =
      Map.ofEntries(
          Map.entry("unresponsive", "khong dap ung"),
          Map.entry("collapsed", "do guc"),
          Map.entry("adult_fever_over_three_days",
              "(?:nguoi lon|toi (?:1[89]|[2-9][0-9]|1[01][0-9]) tuoi)"
                  + " (?:da |van con |bi )?sot (?:keo dai |lien tuc |suot )?(?:da |sau )?"
                  + "(?:(?:(?:hon|tren) (?:3|ba)|[4-9]|[1-9][0-9]|bon|nam|sau|bay|tam|chin|muoi) ngay|"
                  + "tu (?:thu hai den (?:thu (?:sau|bay)|chu nhat)|thu ba den (?:thu bay|chu nhat)|thu tu den chu nhat))"),
          Map.entry("cut_or_graze_pus",
              "vet (?:cat|tray xuoc|tray|xuoc)(?: (?:o )?(?:dau goi|co tay|co chan|ban tay|ban chan|canh tay|tay|chan|vai|lung|khuyu tay)(?: trai| phai)?)?(?: cua toi)? (?:dang )?(?:co|chay) mu"),
          Map.entry("routine_checkup_requested",
              "(?:kiem tra|kham) suc khoe dinh ky"),
          Map.entry("general_hand_hygiene_question",
              "ve sinh tay la gi"),
          Map.entry("general_sleep_hygiene_question",
              "(?:tai lieu|thong tin|kien thuc|tim hieu) ve giac ngu"),
          Map.entry("education_only",
              "chi (?:can thong tin chung|muon tim hieu ve(?= thoi quen ngu| giac ngu| ve sinh tay| cach rua tay))"),
          Map.entry("not_breathing_normally", "tho ngap ca"),
          Map.entry("severe_breathlessness", "kho tho rat (?:nang|du doi)"),
          Map.entry("sudden_facial_droop", ONSET + "meo (?:mot ben )?mat"),
          Map.entry(
              "sudden_arm_weakness",
              ONSET + "(?:tay " + SIDE + " yeu|yeu (?:mot tay|tay " + SIDE + "))"),
          Map.entry(
              "sudden_one_sided_weakness",
              ONSET + "(?:nua nguoi (?:ben " + SIDE + " )?yeu|yeu nua nguoi)"),
          Map.entry("sudden_speech_difficulty", ONSET + "noi kho"),
          Map.entry(
              "seizure_over_five_minutes",
              "co giat lien tuc (?:da )?(?:[6-9]|[1-9][0-9]{1,2}) phut"),
          Map.entry("repeated_seizures", "co giat nhieu con"),
          Map.entry("no_recovery_between_seizures", "chua tinh giua cac con"),
          Map.entry("heavy_bleeding", "chay (?:rat )?nhieu mau|chay mau rat nhieu"),
          Map.entry("unspecified_pain", "(?<=khong con )bi dau|(?<=khong )bi dau|(?<=da het )dau"),
          Map.entry("imminent_suicidal_intent", "sap tu sat ngay"));

  private record FactPattern(Pattern pattern, String fact, boolean useFolded) {}

  private record Mention(int start, int end, String fact) {}

  private final List<FactPattern> patterns;
  private final boolean hasRecentAllergenExposure;
  private final Map<String, Set<String>> qualifiers = SafetyFacts.configured().qualifiers();

  private ChatLexicon(List<FactPattern> patterns, boolean hasRecentAllergenExposure) {
    this.patterns = patterns;
    this.hasRecentAllergenExposure = hasRecentAllergenExposure;
  }

  static ChatLexicon loadDefault() {
    Map<String, String> keywords = SafetyFacts.configured().keywords();
    Set<String> knownFacts = new LinkedHashSet<>(keywords.values());
    List<FactPattern> compiled = new ArrayList<>();

    for (Map.Entry<String, String> entry : keywords.entrySet()) {
      Pattern pattern =
          Pattern.compile(
              "(?<![\\p{L}\\p{N}_])" + Pattern.quote(entry.getKey()) + "(?![\\p{L}\\p{N}_])");
      compiled.add(new FactPattern(pattern, entry.getValue(), false));
    }

    for (Map.Entry<String, String> variant : VARIANTS.entrySet()) {
      if (knownFacts.contains(variant.getKey())) {
        Pattern pattern =
            Pattern.compile(
                "\\b(?:" + variant.getValue() + ")\\b", Pattern.UNICODE_CHARACTER_CLASS);
        compiled.add(new FactPattern(pattern, variant.getKey(), true));
      }
    }

    return new ChatLexicon(compiled, knownFacts.contains("recent_allergen_exposure"));
  }

  static String normalize(String text) {
    if (text == null) {
      return "";
    }
    String nfc = Normalizer.normalize(text.trim(), Normalizer.Form.NFC);
    // Preserve clause boundaries before collapsing whitespace, as in M1 extract_facts.
    return nfc.replaceAll("\\R", ";").replaceAll("(?U)\\s+", " ").strip();
  }

  private static String fold(String text) {
    String replaced = text.replace('đ', 'd').replace('Đ', 'D');
    String nfd = Normalizer.normalize(replaced, Normalizer.Form.NFD);
    return COMBINING_MARKS.matcher(nfd).replaceAll("");
  }

  private enum Assertion { AFFIRMED, RETRACTED, IGNORED }

  private static Assertion classify(String prefix, String mention) {
    String[] presentParts = PRESENT.split(prefix, -1);
    String currentPrefix = presentParts[presentParts.length - 1];
    if (HISTORY.matcher(currentPrefix).find()) {
      return Assertion.IGNORED;
    }
    // In a list, a new explicitly negative phrase can itself name a positive sign.
    if (currentPrefix.endsWith(" va ")
        && (mention.startsWith("khong ") || mention.startsWith("chua "))) {
      return Assertion.AFFIRMED;
    }
    Matcher coordinator = COORDINATOR.matcher(currentPrefix);
    int start = 0;
    while (coordinator.find()) start = coordinator.end();
    Matcher negation = NEGATION.matcher(currentPrefix).region(start, currentPrefix.length());
    if (!negation.find()) {
      return Assertion.AFFIRMED;
    }
    // Require a direct denial, not a hypothetical or a second, nested negation.
    if (PAST.matcher(currentPrefix).find()
        || !CORRECTION.matcher(currentPrefix.substring(negation.start())).matches()) {
      return Assertion.IGNORED;
    }
    return Assertion.RETRACTED;
  }

  Set<String> extractFacts(String normalizedText) {
    Set<String> facts = new LinkedHashSet<>();
    applyTurn(facts, normalizedText);
    return facts;
  }

  /** Apply one user turn in chronological order. Only named corrections change prior facts. */
  void applyTurn(Set<String> facts, String normalizedText) {
    if (normalizedText == null || normalizedText.isBlank()) {
      return;
    }
    // Keep the age with an immediately following fever, never with another subject.
    String normalized = normalize(normalizedText).toLowerCase(Locale.ROOT);
    String lower = HYPOTHETICAL.matcher(AGE_COMMA.matcher(normalized).replaceAll("$1 ")).replaceAll(";");

    boolean noSymptoms = false;
    for (String clause : BREAK.split(lower, -1)) {
      if (clause.isBlank()) {
        continue;
      }
      String folded = fold(clause);
      // Preserve only the educational intent of definition questions, not symptom mentions.
      noSymptoms |= NO_SYMPTOMS.matcher(folded.strip()).matches();
      boolean educational = EDUCATION.matcher(folded).find();

      List<Mention> mentions = new ArrayList<>();
      for (FactPattern fp : patterns) {
        if (educational && !EDUCATION_FACTS.contains(fp.fact())) continue;
        String target = fp.useFolded() ? folded : clause;
        Matcher matcher = fp.pattern().matcher(target);
        while (matcher.find()) {
          int start = matcher.start();
          int end = matcher.end();
          if (!fp.useFolded()) {
            // Literal matches refer to the original clause. Folding can remove marks
            // (e.g. emoji variation selectors) or expand characters before the match.
            start = fold(clause.substring(0, start)).length();
            end = start + fold(matcher.group()).length();
          }
          mentions.add(new Mention(start, end, fp.fact()));
        }
      }
      mentions.sort(
          Comparator.comparingInt(Mention::start)
              .thenComparingInt(Mention::end)
              .thenComparing(Mention::fact));

      // Negation inside a sign ("không đáp ứng") belongs to that sign.
      // Mask its span for later mentions while keeping any preceding cues.
      String context = folded;
      int deniedEnd = -1;
      for (Mention mention : mentions) {
        String prefix = context.substring(0, mention.start());
        String surface = folded.substring(mention.start(), mention.end());
        Matcher location = PAIN_SITE.matcher(folded.substring(mention.end()));
        boolean hasSite = "unspecified_pain".equals(mention.fact()) && location.lookingAt();
        if ("unspecified_pain".equals(mention.fact()) && !hasSite
            && !folded.substring(mention.end()).isBlank()
            && !PAIN_TIME.matcher(folded.substring(mention.end())).matches()) {
          continue;
        }
        if ("heavy_bleeding".equals(mention.fact())
            && INTERNAL.matcher(folded.substring(mention.end())).lookingAt()) {
          continue;
        }
        if ("cut_or_graze_pus".equals(mention.fact()) && SURGERY.matcher(folded).find()) {
          continue;
        }
        Assertion assertion = classify(prefix, surface);
        // A direct denial can cover a list. Do not propagate it through a
        // new predicate or into a sign that starts with its own negation.
        if (assertion == Assertion.IGNORED && deniedEnd >= 0 && deniedEnd <= mention.start()
            && prefix.substring(deniedEnd).equals(" va ")) {
          assertion = Assertion.RETRACTED;
        }
        if (assertion == Assertion.RETRACTED) {
          deniedEnd = mention.end();
          if (mention.fact().equals("fever")) {
            // "sốt cao" also has a standalone synonym, "thân nhiệt cao".
            if (mentions.stream().anyMatch(other -> other.start() == mention.start()
                && other.fact().equals("high_body_temperature"))) continue;
            facts.remove("high_body_temperature");
            facts.remove("very_high_body_temperature");
            facts.remove("adult_fever_over_three_days");
          }
          if ("persistent_fever".equals(mention.fact())) {
            facts.remove("adult_fever_over_three_days");
          }
          // Denying only a qualifier leaves the base sign intact. Denying the base
          // retracts every configured qualifier, including those from earlier turns.
          Set<String> variants = qualifiers.get(mention.fact());
          if (variants != null) {
            if (mentions.stream().anyMatch(other -> other.start() == mention.start()
                && variants.contains(other.fact()))) continue;
            facts.removeAll(variants);
          }
          facts.remove(mention.fact());
          if ("unspecified_pain".equals(mention.fact())) facts.remove("pain_location");
        }
        if (assertion != Assertion.AFFIRMED) {
          continue;
        }
        if (Set.of("chest_pain", "abdominal_pain", "headache").contains(mention.fact())) {
          facts.remove("unspecified_pain");
          facts.remove("pain_location");
        }
        if ("unspecified_pain".equals(mention.fact()) || "feeling_unwell".equals(mention.fact())) {
          if (!facts.contains(mention.fact())) facts.remove("onset");
          if (hasSite) facts.add("pain_location");
          int afterSite = mention.end() + (hasSite ? location.end() : 0);
          String beforeSign = folded.substring(0, mention.start()).strip()
              .replaceFirst(" (?:toi(?: bi| thay)?|bi|thay)$", "").strip();
          if (START_TIME.matcher(folded.substring(afterSite).strip()).matches()
              || START_TIME.matcher(beforeSign).matches()) {
            facts.add("onset");
          }
        }
        facts.add(mention.fact());
        context =
            context.substring(0, mention.start())
                + " ".repeat(mention.end() - mention.start())
                + context.substring(mention.end());
      }
      if (!facts.contains("unspecified_pain") && !facts.contains("feeling_unwell")) {
        facts.remove("onset");
      } else if (START_TIME.matcher(folded.strip()).matches()) {
        facts.add("onset");
      }
    }

    if (noSymptoms) {
      if (facts.contains("routine_checkup_requested")) facts.add("explicit_no_acute_symptoms");
      else if (facts.contains("preventive_consult_requested")) facts.add("explicit_no_current_symptoms");
    }
    if (hasRecentAllergenExposure) {
      for (String sentence : SENTENCE_SPLIT.split(fold(lower), -1)) {
        Matcher matcher = ALLERGY.matcher(sentence);
        while (matcher.find()) {
          if (classify(sentence.substring(0, matcher.start()), "") == Assertion.AFFIRMED
              && !EDUCATION.matcher(sentence).find()) {
            facts.add("recent_allergen_exposure");
          }
        }
      }
    }
  }
}
