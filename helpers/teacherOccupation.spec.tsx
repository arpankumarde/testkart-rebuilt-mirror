import {
  isOccupationRequired,
  isValidOccupation,
  occupationError,
  occupationValue,
} from "./teacherOccupation";
import { schema as occupationSchema } from "../endpoints/teacher/profile/occupation_POST.schema";

const owner = { role: "teacher" as const, teacherRole: "owner" as const, onboardingCompleted: true, currentOccupation: null };

describe("teacher occupation values", () => {
  it("saves a listed option as its label and Other with the typed text", () => {
    expect(occupationValue("Freelancer", "ignored")).toBe("Freelancer");
    expect(occupationValue("Other", "  Home tutor ")).toBe("Other: Home tutor");
  });

  it("asks for a pick, and for text when Other is picked", () => {
    expect(occupationError("", "")).not.toBeNull();
    expect(occupationError("Other", " a ")).not.toBeNull();
    expect(occupationError("Other", "Home tutor")).toBeNull();
    expect(occupationError("Student", "")).toBeNull();
  });

  it("accepts only listed labels or Other with 2-60 characters", () => {
    expect(isValidOccupation("Coaching Teacher")).toBe(true);
    expect(isValidOccupation("Other: Home tutor")).toBe(true);
    expect(isValidOccupation("Other")).toBe(false);
    expect(isValidOccupation("Other: x")).toBe(false);
    expect(isValidOccupation(`Other: ${"x".repeat(61)}`)).toBe(false);
    expect(isValidOccupation("Astronaut")).toBe(false);
  });

  it("the save endpoint schema trims and validates", () => {
    expect(occupationSchema.safeParse({ currentOccupation: " Freelancer " }).success).toBe(true);
    expect(occupationSchema.safeParse({ currentOccupation: "" }).success).toBe(false);
    expect(occupationSchema.safeParse({ currentOccupation: "Anything" }).success).toBe(false);
  });
});

describe("isOccupationRequired", () => {
  it("asks academy owners past onboarding with no occupation", () => {
    expect(isOccupationRequired(owner, false)).toBe(true);
    expect(isOccupationRequired({ ...owner, currentOccupation: "  " }, false)).toBe(true);
  });

  it("does not ask once answered, before onboarding, managers, students or impersonating admins", () => {
    expect(isOccupationRequired({ ...owner, currentOccupation: "Student" }, false)).toBe(false);
    expect(isOccupationRequired({ ...owner, onboardingCompleted: false }, false)).toBe(false);
    expect(isOccupationRequired({ ...owner, teacherRole: "manager" as never }, false)).toBe(false);
    expect(isOccupationRequired({ ...owner, role: "student" as never }, false)).toBe(false);
    expect(isOccupationRequired(owner, true)).toBe(false);
  });
});
