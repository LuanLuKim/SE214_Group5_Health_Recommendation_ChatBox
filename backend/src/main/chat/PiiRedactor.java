package chat;

import java.util.regex.Pattern;

/**
 * Masks email addresses and Vietnamese phone numbers in text a user shares with reviewers (feedback note,
 * shared question and answer). Applying it twice gives the same text.
 */
final class PiiRedactor {
  private static final Pattern EMAIL_PATTERN =
      Pattern.compile("[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\\.[a-zA-Z]{2,}");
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
