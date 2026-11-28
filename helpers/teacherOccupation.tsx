// Client-safe occupation choices for teachers, shared by the onboarding quiz,
// RequiredOccupationDialog and the occupation endpoints.

import type { User } from "./User";

// Same labels the original onboarding quiz saved to teachers.current_occupation,
// so old and new answers group together in admin and sales views.
export const OCCUPATION_OPTIONS = [
  "Coaching Teacher",
  "School Teacher",
  "College Faculty",
  "Full-time Educator",
  "Freelancer",
  "Student",
  "Other",
] as const;

export const OTHER_OCCUPATION = "Other";
export const OTHER_OCCUPATION_MAX = 60;
const OTHER_PREFIX = "Other: ";

export const OCCUPATION_HINT = "Pick the one that fits best. This is not shown on your public profile.";

/** Why the current pick cannot be saved yet, or null when it can. */
export function occupationError(choice: string, otherText: string): string | null {
  if (!choice) return "Pick the one that describes you best";
  if (choice === OTHER_OCCUPATION && otherText.trim().length < 2) return "Tell us what you do";
  return null;
}

/** The stored value: the label itself, or "Other: <what the teacher typed>". */
export function occupationValue(choice: string, otherText: string): string {
  return choice === OTHER_OCCUPATION ? `${OTHER_PREFIX}${otherText.trim()}` : choice;
}

export function isValidOccupation(value: string): boolean {
  if (value.startsWith(OTHER_PREFIX)) {
    const text = value.slice(OTHER_PREFIX.length).trim();
    return text.length >= 2 && text.length <= OTHER_OCCUPATION_MAX;
  }
  return value !== OTHER_OCCUPATION && (OCCUPATION_OPTIONS as readonly string[]).includes(value);
}

/**
 * Academy owners past onboarding with no occupation saved are locked out of the
 * teacher console until they pick one. Team managers and admins impersonating
 * are never asked.
 */
export function isOccupationRequired(
  user: Pick<User, "role" | "teacherRole" | "onboardingCompleted" | "currentOccupation">,
  impersonated: boolean
): boolean {
  if (impersonated || user.role !== "teacher" || user.teacherRole === "manager") return false;
  return user.onboardingCompleted === true && !user.currentOccupation?.trim();
}
