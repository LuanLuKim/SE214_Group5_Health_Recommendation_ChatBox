package accounts.auth;

import java.util.List;
import java.util.UUID;

public final class AccountSelfManagementModels {
  private AccountSelfManagementModels() {}

  public record AccountProfile(
      UUID id, String email, String displayName, String phoneNumber, String avatarUrl) {}

  public record AccountSession(
      UUID id,
      String email,
      String displayName,
      List<String> roles,
      String currentTermsVersion,
      boolean currentTermsAccepted) {}

  public record ProfileUpdateRequest(String displayName, String phoneNumber, String avatarUrl) {}

  public record ChangePasswordRequest(String currentPassword, String newPassword) {}

  public record DeletionConfirmRequest(String code) {}
}
