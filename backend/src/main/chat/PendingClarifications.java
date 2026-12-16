package chat;

import java.time.Duration;
import java.time.Instant;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import safety.api.CareLevel;
import safety.api.SafetyDecision;

/** One explicit follow-up per owned session. Never retain text, negative answers or old symptoms. */
final class PendingClarifications {
  private static final int LIMIT = 512;
  private static final Duration TTL = Duration.ofMinutes(10);
  private static final Set<String> INTENTS = Set.of(
      "routine_checkup_requested", "preventive_consult_requested",
      "general_hand_hygiene_question", "general_sleep_hygiene_question");

  private record Pending(String intent, String field, Instant expires) {}

  private final Map<UUID, Pending> pending = new LinkedHashMap<>();

  synchronized void resume(UUID sessionId, Set<String> current) {
    Pending previous = pending.remove(sessionId);
    if (previous != null && previous.expires().isAfter(Instant.now())
        && current.equals(Set.of(previous.field()))) {
      current.add(previous.intent());
    }
  }

  synchronized void remember(UUID sessionId, Set<String> facts, SafetyDecision decision) {
    if (decision.careLevel() != CareLevel.INSUFFICIENT_INFO
        || decision.missingFields().size() != 1 || facts.size() != 1
        || Collections.disjoint(INTENTS, facts)) return;
    Instant now = Instant.now();
    pending.values().removeIf(item -> !item.expires().isAfter(now));
    if (pending.size() >= LIMIT) pending.remove(pending.keySet().iterator().next());
    pending.put(sessionId, new Pending(facts.iterator().next(), decision.missingFields().getFirst(), now.plus(TTL)));
  }
}
