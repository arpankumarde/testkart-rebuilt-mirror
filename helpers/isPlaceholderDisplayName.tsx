/**
 * True when a display name is not a real name: a system-generated placeholder,
 * or a phone number typed in its place.
 *
 * OTP login is the only path that invents one: both
 * endpoints/auth/mobile-login/verify-otp_POST.ts and its email twin set
 * `User_${id}`. Every other signup path takes a real name from the form or the
 * OAuth provider. "User 123" and "User Not Found" style names are treated the
 * same way, so a student cannot dodge the ask by swapping the underscore for a
 * space.
 *
 * "Userdrakes", "UserID" and "user2301" are names people picked and are left
 * alone: only "User" followed by an underscore or a space counts.
 *
 * A phone number is 10 to 13 digits and nothing else, so +91, a leading 0,
 * spaces and dashes are covered. The mobile app keeps the same rule in
 * src/constants/indianStates.ts (isPlaceholderName).
 */
import { containsEmoji, NAME_EMOJI_MESSAGE } from "./nameEmoji";

const PLACEHOLDER_PATTERN = /^user[_\s]|^\+?([\s().-]*[0-9]){10,13}[\s().-]*$/i;

/** The same rule as a Postgres regex, for matching stored names (e.g. reviews.reviewer_name). */
export const PLACEHOLDER_NAME_SQL_REGEX = "^\\s*user[_\\s]|^\\s*\\+?([\\s().-]*[0-9]){10,13}[\\s().-]*$";

export const PLACEHOLDER_NAME_MESSAGE = "Please enter your real name, not a phone number or a User_ name";

export const isPlaceholderDisplayName = (
  displayName: string | null | undefined
): boolean => {
  if (!displayName) return true;
  return PLACEHOLDER_PATTERN.test(displayName.trim());
};

/** Why a name a student typed cannot be used, or null when it is fine. */
export const displayNameProblem = (displayName: string): string | null => {
  const trimmed = displayName.trim();
  if (trimmed.length < 2) return "Please enter your full name";
  if (trimmed.length > 100) return "Name must be 100 characters or less";
  if (isPlaceholderDisplayName(trimmed)) return PLACEHOLDER_NAME_MESSAGE;
  if (containsEmoji(trimmed)) return NAME_EMOJI_MESSAGE;
  return null;
};

export const REVIEW_NAME_REQUIRED_MESSAGE = "Add your name before leaving a review.";
