package system;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.nio.file.Path;
import java.util.List;
import java.util.Map;
import javax.sql.DataSource;
import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.FileSystemResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.init.ResourceDatabasePopulator;
import support.TestDatabase;

/** Port of apps/api/tests/database.test.ts: every migration runs, the seed is idempotent, constraints hold. */
class DatabaseMigrationTest {
  @Test
  void allMigrationsExecuteSyntheticSeedIsIdempotentAndConstraintsHold() throws Exception {
    DataSource dataSource = TestDatabase.fresh();
    JdbcTemplate db = new JdbcTemplate(dataSource);

    int applied =
        Flyway.configure()
            .dataSource(dataSource)
            .locations("filesystem:" + TestDatabase.DATABASE_DIR.resolve("migrations"))
            .load()
            .info()
            .applied()
            .length;
    // Every file in database/migrations is applied; the count follows the folder, not a literal.
    assertThat(applied).isEqualTo(SyntheticSeedRunner.sqlFiles(TestDatabase.DATABASE_DIR.resolve("migrations")).size());

    List<Path> seeds = SyntheticSeedRunner.sqlFiles(TestDatabase.DATABASE_DIR.resolve("seeds"));
    for (int run = 0; run < 2; run++) {
      var populator = new ResourceDatabasePopulator();
      populator.setSqlScriptEncoding("UTF-8");
      for (Path seed : seeds) populator.addScript(new FileSystemResource(seed));
      populator.execute(dataSource);
    }

    assertThat(count(db, "SELECT count(*) FROM accounts.users")).isEqualTo(3);
    assertThat(
            count(
                db,
                """
                SELECT count(*) FROM accounts.users u
                WHERE NOT EXISTS (
                  SELECT 1 FROM accounts.user_roles ur
                  WHERE ur.user_id = u.id AND ur.role = 'USER'
                )
                """))
        .isZero();
    assertThat(count(db, "SELECT count(*) FROM accounts.user_roles WHERE role = 'GUEST'"))
        .isZero();
    assertRejected(
        db,
        "INSERT INTO accounts.user_roles (user_id, role) VALUES ('00000000-0000-4000-8000-000000000001','GUEST')");
    assertThat(count(db, "SELECT count(*) FROM knowledge.articles WHERE review_status = 'APPROVED'")).isEqualTo(1);
    assertThat(count(db, "SELECT count(*) FROM safety.rules WHERE review_status = 'APPROVED'")).isZero();
    // UC-16: one rule per authoring state for the UI, all synthetic, none loadable.
    assertThat(count(db, "SELECT count(*) FROM safety.rules")).isEqualTo(4);
    assertThat(count(db, "SELECT count(*) FROM safety.rules WHERE NOT is_synthetic")).isZero();
    assertThat(count(db, "SELECT count(DISTINCT review_status) FROM safety.rules")).isEqualTo(3);

    assertRejected(db, "INSERT INTO accounts.user_roles VALUES ('00000000-0000-4000-8000-999999999999','USER')");
    assertRejected(db, "INSERT INTO health.daily_metrics VALUES ('00000000-0000-4000-8000-000000000001','2026-10-26',65,30)");
    assertRejected(db, "INSERT INTO chat.feedback VALUES ('00000000-0000-4000-8000-000000000099','OTHER','', 'unpaired',NULL,now())");

    // UC-12: dev templates are synthetic only; one goal value set; one active plan per user.
    assertThat(count(db, "SELECT count(*) FROM lifestyle.templates WHERE NOT is_synthetic")).isZero();
    assertThat(count(db, "SELECT count(DISTINCT goal) FROM lifestyle.templates WHERE review_status = 'APPROVED'")).isEqualTo(4);
    assertRejected(
        db,
        "INSERT INTO lifestyle.templates (id, title, goal, activities, source_url) VALUES ('00000000-0000-4000-8000-000000000097','[TEST]','RUN','[]','https://example.invalid')");
    assertRejected(
        db,
        "INSERT INTO lifestyle.plans (id, user_id, template_id, started_on) VALUES ('00000000-0000-4000-8000-000000000096','00000000-0000-4000-8000-000000000001','00000000-0000-4000-8000-000000000070','2026-11-15')");
    assertRejected(
        db,
        "UPDATE lifestyle.plans SET ended_on = started_on - 1 WHERE id = '00000000-0000-4000-8000-000000000051'");

    // UC-14: seeded reminder gets every day by default; invalid schedules and duplicate sends are rejected.
    Map<String, Object> reminder =
        db.queryForMap(
            "SELECT array_to_string(days_of_week, ',') AS days, enabled FROM lifestyle.reminders WHERE id = '00000000-0000-4000-8000-000000000052'");
    assertThat(reminder).containsEntry("days", "1,2,3,4,5,6,7").containsEntry("enabled", false);
    String columns =
        "INSERT INTO lifestyle.reminders (id, user_id, content, local_time, channel, days_of_week) VALUES ('00000000-0000-4000-8000-000000000098','00000000-0000-4000-8000-000000000001'";
    assertRejected(db, columns + ", '   ', '07:00', 'EMAIL', '{1}')");
    assertRejected(db, columns + ", 'Uống nước', '07:00', 'EMAIL', '{}')");
    assertRejected(db, columns + ", 'Uống nước', '07:00', 'EMAIL', '{0,8}')");
    assertRejected(db, columns + ", 'Uống nước', '07:00', 'SMS', '{1}')");

    String delivery =
        "INSERT INTO lifestyle.reminder_deliveries (id, reminder_id, scheduled_for, channel) VALUES ('%s','00000000-0000-4000-8000-000000000052','2026-11-17T13:00:00Z','EMAIL')";
    db.execute(delivery.formatted("00000000-0000-4000-8000-000000000060"));
    assertRejected(db, delivery.formatted("00000000-0000-4000-8000-000000000061"));
    assertRejected(db, "UPDATE lifestyle.reminder_deliveries SET status = 'SENT' WHERE id = '00000000-0000-4000-8000-000000000060'");
    db.execute(
        "UPDATE lifestyle.reminder_deliveries SET status = 'SENT', sent_at = now(), attempt_count = 1 WHERE id = '00000000-0000-4000-8000-000000000060'");
    db.execute("DELETE FROM lifestyle.reminders WHERE id = '00000000-0000-4000-8000-000000000052'");
    assertThat(count(db, "SELECT count(*) FROM lifestyle.reminder_deliveries")).isZero();

    // UC-17: seeded feedback waits in the queue; RESOLVED and resolved_at always go together.
    String feedback = "UPDATE chat.feedback SET %s WHERE id = '00000000-0000-4000-8000-000000000043'";
    assertThat(count(db, "SELECT count(*) FROM chat.feedback WHERE status = 'OPEN' AND resolved_at IS NULL"))
        .isEqualTo(1);
    assertRejected(db, feedback.formatted("status = 'RESOLVED'"));
    assertRejected(db, feedback.formatted("resolved_at = now()"));
    assertRejected(db, feedback.formatted("status = 'DONE', resolved_at = now()"));
    db.execute(feedback.formatted("status = 'RESOLVED', resolved_at = now()"));

    // UC-03: one pending deletion challenge per account, at most 5 attempts.
    String user = "00000000-0000-4000-8000-000000000001";
    String challenge =
        "INSERT INTO accounts.account_deletion_challenges (user_id, otp_salt, otp_hash, attempt_count, expires_at, resend_after) VALUES ('"
            + user
            + "', '00000000-0000-4000-8000-000000000071', 'hash', %d, now() + interval '10 minutes', now() + interval '1 minute')";
    assertRejected(db, challenge.formatted(6));
    db.execute(challenge.formatted(0));
    assertRejected(db, challenge.formatted(0));

    db.execute(
        "INSERT INTO knowledge.review_events "
            + "(id, subject_type, subject_id, reviewer_id, decision) VALUES "
            + "('00000000-0000-4000-8000-000000000099','ARTICLE',"
            + "'00000000-0000-4000-8000-000000000010','"
            + user
            + "','APPROVED')");
    db.execute(
        "INSERT INTO accounts.admin_audit_logs "
            + "(id, actor_user_id, action, target_type, target_id, details) VALUES "
            + "('00000000-0000-4000-8000-000000000098','"
            + user
            + "','USER_CREATED','USER','"
            + user
            + "','{\"email\":\"private@example.test\"}')");

    // UC-03: deleting the account removes every personal row; anonymous feedback stays.
    db.execute("DELETE FROM accounts.users WHERE id = '" + user + "'");
    for (String owned :
        List.of(
            "accounts.account_deletion_challenges",
            "accounts.user_roles",
            "accounts.consents",
            "health.profiles",
            "health.daily_metrics",
            "chat.sessions",
            "lifestyle.plans")) {
      assertThat(count(db, "SELECT count(*) FROM " + owned + " WHERE user_id = '" + user + "'"))
          .as(owned)
          .isZero();
    }
    assertThat(count(db, "SELECT count(*) FROM chat.messages WHERE session_id = '00000000-0000-4000-8000-000000000040'"))
        .isZero();
    assertThat(count(db, "SELECT count(*) FROM lifestyle.completions WHERE plan_id = '00000000-0000-4000-8000-000000000051'"))
        .isZero();
    assertThat(count(db, "SELECT count(*) FROM chat.feedback")).isEqualTo(1);
    assertThat(
            count(
                db,
                "SELECT count(*) FROM knowledge.review_events WHERE id = "
                    + "'00000000-0000-4000-8000-000000000099' AND reviewer_id IS NULL"))
        .isEqualTo(1);
    assertThat(
            count(
                db,
                "SELECT count(*) FROM accounts.admin_audit_logs WHERE "
                    + "id = '00000000-0000-4000-8000-000000000098' "
                    + "AND actor_user_id IS NULL"))
        .isEqualTo(1);
  }

  private static int count(JdbcTemplate db, String sql) {
    Integer value = db.queryForObject(sql, Integer.class);
    return value == null ? 0 : value;
  }

  private static void assertRejected(JdbcTemplate db, String sql) {
    assertThatThrownBy(() -> db.execute(sql)).isInstanceOf(Exception.class);
  }
}
