package accounts.auth;

import accounts.persistence.AccountRegistrationRepository;
import accounts.rbac.AccountRbacRepository;
import java.util.UUID;
import org.springframework.context.annotation.Profile;
import org.springframework.http.HttpStatus;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtException;
import org.springframework.stereotype.Component;
import shared.web.ApiException;

/** Registration is public. Check the cookies without renewing a session or consuming an OTP. */
@Component
@Profile("postgres")
public class RegistrationSessionGuard {
  private final JwtDecoder decoder;
  private final AccountRbacRepository accounts;
  private final AccountRegistrationRepository sessions;

  public RegistrationSessionGuard(
      JwtDecoder decoder, AccountRbacRepository accounts, AccountRegistrationRepository sessions) {
    this.decoder = decoder;
    this.accounts = accounts;
    this.sessions = sessions;
  }

  public void requireGuest(String access, String refresh) {
    if (activeAccess(access)
        || (refresh != null && refresh.length() == 43
            && sessions.hasActiveRefreshToken(AccessTokenService.hashRefreshToken(refresh)))) {
      throw new ApiException(
          HttpStatus.FORBIDDEN, "ALREADY_SIGNED_IN", "Vui lòng đăng xuất trước khi đăng ký tài khoản mới.");
    }
  }

  private boolean activeAccess(String access) {
    if (access == null || access.isBlank()) return false;
    UUID userId;
    try {
      String subject = decoder.decode(access).getSubject();
      if (subject == null) return false;
      userId = UUID.fromString(subject);
    } catch (JwtException | IllegalArgumentException invalidCookie) {
      return false;
    }
    return accounts.findUserStatus(userId, false).filter("ACTIVE"::equals).isPresent();
  }
}
