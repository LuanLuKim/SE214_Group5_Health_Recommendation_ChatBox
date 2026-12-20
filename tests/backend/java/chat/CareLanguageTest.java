package chat;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import org.junit.jupiter.api.Test;

class CareLanguageTest {
  record Example(String text, List<String> include, List<String> exclude) {}

  @Test
  void recognisesCurrentCareRequestsAndRespectsBoundaries() throws Exception {
    var cases = Path.of("tests/care-language.json");
    if (!Files.exists(cases)) cases = Path.of("..").resolve(cases);
    var lexicon = ChatLexicon.loadDefault();
    for (var row : new ObjectMapper().readValue(cases.toFile(), Example[].class)) {
      var facts = lexicon.extractFacts(row.text());
      for (String fact : row.include()) assertThat(facts).as(row.text()).contains(fact);
      for (String fact : row.exclude()) assertThat(facts).as(row.text()).doesNotContain(fact);
    }
  }
}
