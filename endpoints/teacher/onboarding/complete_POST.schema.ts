import { z } from "zod";
import superjson from "superjson";
import { User } from "../../../helpers/User";
import { MAX_EXAM_FOCUS } from "../../../helpers/examFocusShared";

export const schema = z
  .object({
  teachingCategories: z.array(z.string()).min(1),
  subjects: z.array(z.string()).min(1),
  // Official exam ids, saved as the teacher's exam focus. MCP callers may send official
  // exam names in targetExams instead.
  examIds: z.array(z.number().int().positive()).min(1).max(MAX_EXAM_FOCUS).optional(),
  targetExams: z.array(z.string()).min(1).max(MAX_EXAM_FOCUS).optional(),
  // Sent by the web quiz. Optional so MCP callers that skip it still complete onboarding.
  currentOccupation: z.string().trim().max(80, "Occupation must be 80 characters or fewer").optional(),
  // Asked by the original 10-step quiz; the current quiz leaves these out and
  // older MCP callers may still send them.
  teachingExperienceLevel: z.string().optional(),
  contentTypes: z.array(z.string()).min(1),
  languages: z.array(z.string()).min(1),
  goals: z.string().optional(),
  discoverySource: z.string().optional(),
  
  academyName: z.string().optional(),
  schoolCollegeName: z.string().optional(),
  location: z.string().optional(),
  websiteUrl: z.string().optional(),
  socialLinks: z
    .object({
      youtube: z.string().optional(),
      telegram: z.string().optional(),
      instagram: z.string().optional(),
      linkedin: z.string().optional(),
    })
    .optional(),
  signupSource: z.string().optional(),
  // Sent only when the account is missing them; the handler requires them then.
  mobileNumber: z
    .string()
    .regex(/^[6-9]\d{9}$/, "Please enter a valid 10-digit Indian mobile number")
    .optional(),
  email: z.string().trim().toLowerCase().email("Please enter a valid email address").optional(),
  })
  .refine((input) => (input.examIds?.length ?? 0) > 0 || (input.targetExams?.length ?? 0) > 0, {
    message: "Please pick at least one exam",
    path: ["examIds"],
  });

export type InputType = z.infer<typeof schema>;

export type OutputType = User;

export const postTeacherOnboardingComplete = async (
  body: InputType,
  init?: RequestInit
): Promise<OutputType> => {
  const validatedInput = schema.parse(body);
  const result = await fetch(`/_api/teacher/onboarding/complete`, {
    method: "POST",
    body: superjson.stringify(validatedInput),
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  if (!result.ok) {
    const errorObject = superjson.parse<{ error: string }>(await result.text());
    throw new Error(errorObject.error);
  }
  return superjson.parse<OutputType>(await result.text());
};