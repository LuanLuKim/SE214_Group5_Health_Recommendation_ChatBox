package accounts.rbac;

import accounts.persistence.AccountRegistrationRepository;
import java.nio.charset.StandardCharsets;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Locale;
import java.util.UUID;
import java.util.regex.Pattern;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Profile;
import org.springframework.core.env.Environment;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Demo environment only (SCRUM-50): creates a "Người dùng" and a "Chuyên gia nội dung" account
 * that can log in, so the demo covers every role. The admin still comes from {@link
 * AdminAccountBootstrap}; "Khách" needs no account. Emails and passwords come only from
 * DEMO_USER_* and DEMO_EXPERT_*; nothing is built in. Refused when APP_ENV=production.
 *
 * <p>Idempotent: an existing account is kept as is (password untouched) when it already holds the
 * expected roles; otherwise startup fails rather than silently changing someone's privileges.
 */
@Component
@Profile("postgres")
@ConditionalOnProperty(prefix = "app.accounts.demo", name = "enabled", havingValue = "true")
public class DemoAccountBootstrap implements ApplicationRunner {
  private static final Pattern EMAIL =
      Pattern.compile(
          "^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@(?:[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?\\.)+[A-Za-z]{2,63}$");

  record DemoAccount(String variable, String email, String password, String displayName, List<String> roles) {}

  private final AccountRbacRepository repository;
  private final AccountRegistrationRepository registration;
  private final PasswordEncoder passwordEncoder;
  private final TransactionTemplate transaction;
  private final String termsVersion;
  private final List<DemoAccount> accounts;

  public DemoAccountBootstrap(
      AccountRbacRepository repository,
      AccountRegistrationRepository registration,
      PasswordEncoder passwordEncoder,
      TransactionTemplate transaction,
      Environment environment) {
    this.repository = repository;
    this.registration = registration;
    this.passwordEncoder = passwordEncoder;
    this.transaction = transaction;
    this.termsVersion = environment.getProperty("app.accounts.terms-version", "v1");
    this.accounts =
        List.of(
            account(environment, "DEMO_USER", "user", "Người dùng demo", List.of("USER")),
            account(
                environment,
                "DEMO_EXPERT",
                "expert",
                "Chuyên gia nội dung demo",
                List.of("USER", "CONTENT_EXPERT")));
  }

  private static DemoAccount account(
      Environment environment, String variable, String key, String name, List<String> roles) {
    String prefix = "app.accounts.demo." + key + "-";
    return new DemoAccount(
        variable,
        environment.getProperty(prefix + "email", "").trim().toLowerCase(Locale.ROOT),
        environment.getProperty(prefix + "password", ""),
        name,
        roles);
  }

  @Override
  public void run(ApplicationArguments args) {
    if ("production".equalsIgnoreCase(System.getenv("APP_ENV")))
      throw new IllegalStateException("Demo accounts are disabled in production.");
    for (DemoAccount account : accounts) validate(account);
    if (accounts.get(0).email().equals(accounts.get(1).email()))
      throw new IllegalStateException("DEMO_USER_EMAIL and DEMO_EXPERT_EMAIL must differ.");
    transaction.executeWithoutResult(status -> accounts.forEach(this::ensure));
  }

  private static void validate(DemoAccount account) {
    int bytes = account.password().getBytes(StandardCharsets.UTF_8).length;
    if (!EMAIL.matcher(account.email()).matches()
        || account.email().length() > 254
        || bytes < 12
        || bytes > 72
        || account.password().codePoints().anyMatch(Character::isISOControl))
      throw new IllegalStateException(
          "Set "
              + account.variable()
              + "_EMAIL to a valid email and "
              + account.variable()
              + "_PASSWORD to a 12-72 byte secret when DEMO_ACCOUNTS_ENABLED=true.");
  }

  private void ensure(DemoAccount account) {
    var existing = repository.findUserIdByEmail(account.email());
    if (existing.isPresent()) {
      UUID id = existing.get();
      if (!repository.findUserRoles(id).containsAll(account.roles()))
        throw new IllegalStateException(
            account.variable() + "_EMAIL already belongs to an account without the demo roles.");
      return;
    }
    UUID id = UUID.randomUUID();
    OffsetDateTime now = OffsetDateTime.now(ZoneOffset.UTC);
    repository.createUser(id, account.email(), account.displayName(), passwordEncoder.encode(account.password()), now);
    for (String role : account.roles()) if (!"USER".equals(role)) repository.grantRole(id, role);
    registration.insertConsent(id, termsVersion, true, true, true, now);
    repository.insertAuditLog(
        id,
        "DEMO_ACCOUNT_BOOTSTRAPPED",
        "USER",
        id.toString(),
        "{\"roles\":\"" + String.join(",", account.roles()) + "\"}");
  }
}
