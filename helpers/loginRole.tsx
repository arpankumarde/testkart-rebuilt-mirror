import { z } from "zod";

/**
 * The side a login or sign-up is for. "user" is the student side; "student" is accepted as the same thing,
 * since the accounts are now named students and teachers and outside clients send it.
 */
export const loginRoleSchema = z
  .enum(["user", "student", "teacher"])
  .transform((role): "user" | "teacher" => (role === "teacher" ? "teacher" : "user"));
