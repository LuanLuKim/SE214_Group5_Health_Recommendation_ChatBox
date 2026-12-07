package chat;

import java.util.regex.Pattern;

/**
 * Masks email addresses and Vietnamese phone numbers in text a user shares with reviewers (feedback
 * reason, note, shared question and answer). Applying it twice gives the same text. The email quantifiers
 * are bounded so that a long text without a contact is still scanned quickly.
 */
final class PiiRedactor {
  private static final Pattern EMAIL_PATTERN =
      Pattern.compile("[a-zA-Z0-9._%+-]{1,64}@[a-zA-Z0-9.-]{1,253}\\.[a-zA-Z]{2,63}");
  private static final Pattern PHONE_PATTERN =
      Pattern.compile("(?<!\\d)(?:\\+84|0)(?:[\\s.-]?\\d){9,10}(?!\\d)");

  private PiiRedactor() {}

  static String redact(String text) {
    if (text == null) {
      return null;
    }
    String cleaned = EMAIL_PATTERN.matcher(text).replaceAll("[REDACTED_EMAIL]");
    return PHONE_PATTERN.matcher(cleaned).replaceAll("[REDACTED_PHONE]");
  }
}
