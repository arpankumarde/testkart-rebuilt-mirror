import { useAuth } from "./useAuth";
import { isPlaceholderDisplayName } from "./isPlaceholderDisplayName";

/**
 * True while a signed-in student still carries a generated `User_<id>` name.
 * StudentNameGate then shows the blocking RequiredNameDialog on every web page
 * (bar a test in progress and the sign-in pages), and the student dashboard
 * holds back its content. Admins impersonating a student are never blocked, so
 * they cannot be pushed into renaming someone else's account.
 *
 * Web only: the mobile app reads the same session but has no such gate. New
 * OTP accounts are asked inside the login form first (LoginNameStep).
 */
export const useStudentNameRequired = (): boolean => {
  const { authState } = useAuth();
  if (authState.type !== "authenticated") return false;
  if (authState.user.role !== "student") return false;
  if (authState.impersonatorAdminId) return false;
  return isPlaceholderDisplayName(authState.user.displayName);
};