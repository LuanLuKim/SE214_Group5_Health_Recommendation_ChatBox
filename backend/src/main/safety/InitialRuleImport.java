package safety;

import com.fasterxml.jackson.databind.ObjectMapper;
import java.io.IOException;
import java.util.HashSet;
import java.util.List;
import java.util.UUID;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** Synchronize the bundled catalog with pending UC-16 submissions. Only UC-17 can approve or activate a rule. */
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
    var resource = new ClassPathResource("safety/quy_tac_canh_bao.json");
    try (var stream = resource.getInputStream()) {
      synchronize(json.readValue(stream, RuleDraftInput[].class));
    }
  }

  void synchronize(RuleDraftInput[] catalog) {
    repository.lockForInitialImport();
    var names = new HashSet<String>();
    for (RuleDraftInput raw : catalog) {
      RuleDraftInput input = raw.validated();
      if (!names.add(input.name())) throw new IllegalStateException("Duplicate safety catalog name");
      var candidates = repository.importCandidates(input);
      if (candidates.isEmpty()) {
        UUID id = UUID.fromString(drafts.create(input).id());
        drafts.submit(id).orElseThrow(
            () -> new IllegalStateException("Could not submit initial safety rule " + id));
        repository.rememberImport(id);
      } else if (candidates.size() == 1) {
        synchronizePending(candidates.getFirst(), input);
      }
      // Ambiguous matches require manual reconciliation. Do not update or insert another copy.
    }
  }

  private void synchronizePending(RuleRepository.ImportCandidate row, RuleDraftInput input) {
    if (!row.pending()) return;
    boolean changed = !input.equals(row.current());
    if (row.catalogName() == null) {
      // Pre-V027 submissions can be adopted only on an exact match or with missing specialties.
      if (changed && !matchesWithoutSpecialties(row.current(), input)) return;
    } else if (!row.catalogName().equals(input.name()) || !row.untouched() || !changed) {
      return;
    }
    if (changed) repository.updatePendingImport(row.id(), input);
    repository.rememberImport(row.id());
  }

  private static boolean matchesWithoutSpecialties(RuleDraftInput current, RuleDraftInput input) {
    return current.equals(new RuleDraftInput(input.name(), input.conditions(), input.requiredFields(),
        input.careLevel(), List.of(), input.sourceName(), input.sourceUrl()));
  }
}
