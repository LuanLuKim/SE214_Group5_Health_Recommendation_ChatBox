package chat;

import static org.junit.jupiter.api.Assertions.assertEquals;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.stream.Stream;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.Arguments;
import org.junit.jupiter.params.provider.MethodSource;

class ChatLexiconReviewCasesTest {

  private static final ObjectMapper JSON = new ObjectMapper();
  private static final ChatLexicon LEXICON = ChatLexicon.loadDefault();

  private static Path resolveReviewJson() {
    List<Path> candidates =
        List.of(
            Path.of("docs/reviews/scrum52/rules-01-12-review-2026-12-12.json"),
            Path.of("../docs/reviews/scrum52/rules-01-12-review-2026-12-12.json"));
    return candidates.stream()
        .filter(Files::exists)
        .findFirst()
        .orElseThrow(
            () ->
                new IllegalStateException(
                    "Cannot find docs/reviews/scrum52/rules-01-12-review-2026-12-12.json"));
  }

  static Stream<Arguments> reviewCases() throws IOException {
    JsonNode root = JSON.readTree(resolveReviewJson().toFile());
    List<Arguments> args = new ArrayList<>();
    for (JsonNode entry : root.get("entries")) {
      int number = entry.get("number").asInt();
      JsonNode conditionsNode = entry.get("rule").get("conditions");
      List<String> allConditions = new ArrayList<>();
      for (JsonNode cond : conditionsNode.path("all")) {
        allConditions.add(cond.asText());
      }
      List<String> anyConditions = new ArrayList<>();
      for (JsonNode cond : conditionsNode.path("any")) {
        anyConditions.add(cond.asText());
      }
      for (JsonNode c : entry.get("cases")) {
        String id = String.format("%02d-%s", number, c.get("kind").asText());
        args.add(
            Arguments.of(
                id,
                allConditions,
                anyConditions,
                c.get("text").asText(),
                c.get("expected_match").asBoolean()));
      }
    }
    return args.stream();
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("reviewCases")
  void reviewCasesMatchExpectedRuleOutcome(
      String caseId,
      List<String> allConditions,
      List<String> anyConditions,
      String text,
      boolean expectedMatch) {
    Set<String> facts = LEXICON.extractFacts(text);
    // Check extraction against the fixture. ApprovedRulesTest covers rule eligibility.
    boolean hasConditions = !allConditions.isEmpty() || !anyConditions.isEmpty();
    boolean allMatch = facts.containsAll(allConditions);
    boolean anyMatch = anyConditions.isEmpty() || anyConditions.stream().anyMatch(facts::contains);
    boolean actualMatch = hasConditions && allMatch && anyMatch;
    assertEquals(
        expectedMatch,
        actualMatch,
        () ->
            "Case "
                + caseId
                + " facts="
                + facts
                + " all="
                + allConditions
                + " any="
                + anyConditions);
  }

  static Stream<Arguments> corrections() throws IOException {
    Path cases = resolveReviewJson().getParent().resolve("../../../tests/fixtures/chat-corrections.json").normalize();
    List<Arguments> result = new ArrayList<>();
    for (JsonNode row : JSON.readTree(cases.toFile())) {
      List<String> turns = new ArrayList<>();
      Set<String> expected = new LinkedHashSet<>();
      row.get("turns").forEach(value -> turns.add(value.asText()));
      row.get("expected").forEach(value -> expected.add(value.asText()));
      result.add(Arguments.of(turns, expected));
    }
    return result.stream();
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("corrections")
  void directCorrectionsHaveTheSameScopeWithinAndAcrossTurns(List<String> turns, Set<String> expected) {
    Set<String> facts = new LinkedHashSet<>();
    turns.forEach(turn -> LEXICON.applyTurn(facts, turn));
    assertEquals(expected, facts);
    assertEquals(expected, LEXICON.extractFacts(String.join(". ", turns)));
  }

  static Stream<Arguments> compoundClauseCases() {
    return Stream.of(
        Arguments.of("Tôi không sốt\nTôi đang khó thở nặng", Set.of("breathlessness", "severe_breathlessness")),
        Arguments.of("Tôi không sốt\r\nTôi đang đau ngực", Set.of("chest_pain")),
        Arguments.of("❤️ Tôi đang khó thở nặng", Set.of("breathlessness", "severe_breathlessness")),
        Arguments.of("❤️ Tôi không đau ngực nhưng đang khó thở rất nặng", Set.of("breathlessness", "severe_breathlessness")),
        Arguments.of("❤️ Chảy máu nhiều trong bụng", Set.of()),
        Arguments.of("안녕 đau ngực", Set.of("chest_pain")),
        Arguments.of("Không đau ngực nhưng đang khó thở rất nặng", Set.of("breathlessness", "severe_breathlessness")),
        Arguments.of("Không đau ngực mà đang khó thở rất nặng", Set.of("breathlessness", "severe_breathlessness")),
        Arguments.of("Khong kho tho ma dau nguc", Set.of("chest_pain")),
        Arguments.of("Khong bi kho tho va dang dau nguc", Set.of("chest_pain")),
        Arguments.of("Tôi không sốt, không đau đầu, vẫn ho", Set.of("cough")),
        Arguments.of("Từng bất tỉnh nhưng bây giờ không thở được", Set.of("unable_to_breathe")),
        Arguments.of("Đau ngực là gì? Tôi đang khó thở", Set.of("breathlessness")),
        Arguments.of("Tôi đang khó thở nặng, phải làm gì?", Set.of("breathlessness", "severe_breathlessness")),
        Arguments.of("Không chỉ đau ngực mà còn khó thở", Set.of("chest_pain", "breathlessness")),
        Arguments.of("Không đau ngực và khó thở", Set.of()),
        Arguments.of("Tôi không bị ngã quỵ nhưng không phản ứng", Set.of("unresponsive")),
        Arguments.of("Hôm qua không đau đầu nhưng hôm nay đau đầu", Set.of("headache")),
        Arguments.of("Không biết vì sao tôi đang đau ngực", Set.of("chest_pain")),
        Arguments.of("Tôi đang thấy không khỏe và đau đầu", Set.of("feeling_unwell", "headache")),
        Arguments.of("Đột ngột yếu tay phải", Set.of("sudden_arm_weakness")),
        Arguments.of("Tay trái yếu hẳn", Set.of()),
        Arguments.of("Co giật liên tục đã 15 phút", Set.of("seizure_over_five_minutes")),
        Arguments.of("Chảy máu nhiều trong bụng, vết thương ở chân chảy máu nhiều", Set.of("heavy_bleeding")),
        Arguments.of("Tôi dị ứng tôm, vừa ăn cá thì sưng họng", Set.of("throat_swelling")),
        Arguments.of("Tôi dị ứng đậu, vừa ăn đậu thì sưng họng", Set.of("recent_allergen_exposure", "throat_swelling")),
        Arguments.of("Da tung kho tho nang nhung hien dang sot", Set.of("fever")),
        Arguments.of("Tôi không đang khó thở nặng", Set.of()),
        Arguments.of("Không thở được và môi tím", Set.of("unable_to_breathe", "blue_lips")),
        Arguments.of("Tôi không bị sốt nhưng đau đầu là gì?", Set.of()),
        Arguments.of("Không đau đầu và tôi bị đau ngực", Set.of("chest_pain")),
        Arguments.of("Tôi có tiền sử đau ngực và hiện tại khó thở", Set.of("breathlessness")),
        Arguments.of("Bất tỉnh là gì và tôi đang sốt", Set.of("fever")),
        Arguments.of("Tôi không bị khó thở, nhưng vừa bị ngã quỵ", Set.of("collapsed")),
        Arguments.of("Không bị dị ứng tôm, vừa ăn tôm thì sưng lưỡi", Set.of("tongue_swelling")),
        Arguments.of("Tôi không đau ngực, nay đau ngực", Set.of("chest_pain")),
        Arguments.of("Tôi không còn khó thở nặng nữa", Set.of()),
        Arguments.of("Tôi từng ngã quỵ và không thở bình thường", Set.of()),
        Arguments.of("Tôi đang đau ngực và không khó thở", Set.of("chest_pain")),
        Arguments.of("Không đau đầu và không thở được", Set.of("unable_to_breathe")),
        Arguments.of("Tôi không sốt và vẫn đau ngực", Set.of("chest_pain")),
        Arguments.of("Không ngã quỵ kèm khó thở", Set.of()),
        Arguments.of("Năm ngoái tôi bị sốt, nay không sốt nhưng ho", Set.of("cough")),
        Arguments.of("Chảy máu nhiều ở trong bụng", Set.of()),
        Arguments.of("Tôi dị ứng tôm, vừa ăn tôm hùm thì sưng họng", Set.of("throat_swelling")),
        Arguments.of("Tôi dị ứng đậu phộng, vừa ăn đậu phộng xong thì sưng lưỡi", Set.of("recent_allergen_exposure", "tongue_swelling")),
        Arguments.of("Tôi không có tiền sử đau đầu nhưng đang khó thở", Set.of("breathlessness")),
        Arguments.of("Bị khó thở nặng từ hôm qua đến giờ", Set.of("breathlessness", "severe_breathlessness")),
        Arguments.of("Tôi bị chảy máu nhiều trong 5 phút", Set.of("heavy_bleeding")),
        Arguments.of("Tôi chưa từng ngã quỵ", Set.of()),
        Arguments.of("Tôi từng ngã quỵ nhưng hiện lại ngã quỵ", Set.of("collapsed")),
        Arguments.of("Tôi đang khó thở nặng có nguy hiểm không?", Set.of("breathlessness", "severe_breathlessness")),
        Arguments.of("Tôi muốn tìm hiểu về khó thở nặng", Set.of()),
        Arguments.of("Khó thở nặng là gì, còn tôi chỉ đau đầu", Set.of("headache")),
        Arguments.of("Tôi đang đau đầu và muốn hỏi khó thở nặng là gì", Set.of("headache")));
  }

  @ParameterizedTest(name = "{0}")
  @MethodSource("compoundClauseCases")
  void extractFactsMatchesM1CompoundClauseCases(String text, Set<String> expectedFacts) {
    assertEquals(expectedFacts, LEXICON.extractFacts(text));
  }
}
