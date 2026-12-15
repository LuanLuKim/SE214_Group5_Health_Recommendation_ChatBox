package safety;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.util.UUID;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** Initialize an empty rule set via UC-16. Only UC-17 can approve or activate a rule. */
@Component
@Profile("postgres")
public class InitialRuleImport implements ApplicationRunner {
  private final RuleRepository repository;
  private final RuleDraftService drafts;
  private final ObjectMapper json;

  public InitialRuleImport(RuleRepository repository, RuleDraftService drafts, ObjectMapper json) {
    this.repository = repository;
    this.drafts = drafts;
    this.json = json;
  }

  @Override
  @Transactional(rollbackFor = IOException.class)
  public void run(ApplicationArguments args) throws IOException {
    if (!repository.lockForInitialImport()) return;
    var resource = new ClassPathResource("safety/quy_tac_canh_bao.json");
    try (var stream = resource.getInputStream()) {
      for (RuleDraftInput input : json.readValue(stream, RuleDraftInput[].class)) {
        SafetyRule rule = drafts.create(input);
        drafts.submit(UUID.fromString(rule.id())).orElseThrow(
            () -> new IllegalStateException("Could not submit initial safety rule " + rule.id()));
      }
    }
  }
}
