import { displayNameProblem, isPlaceholderDisplayName, PLACEHOLDER_NAME_MESSAGE } from "./isPlaceholderDisplayName";

describe("isPlaceholderDisplayName", () => {
  it("treats missing and generated names as placeholders", () => {
    for (const name of [null, undefined, "", "User_123", "user 123", " User_9 "]) {
      expect(isPlaceholderDisplayName(name)).withContext(String(name)).toBeTrue();
    }
  });

  it("treats a phone number as a placeholder", () => {
    for (const name of ["9876543210", " 9876543210 ", "98765 43210", "+91 98765-43210", "09876543210", "919876543210"]) {
      expect(isPlaceholderDisplayName(name)).withContext(name).toBeTrue();
    }
  });

  it("leaves real names alone, including names with digits", () => {
    for (const name of ["Asha Rao", "A. K. Singh", "user2301", "Userdrakes", "Ravi 9876543210", "Ravi123", "राहुल"]) {
      expect(isPlaceholderDisplayName(name)).withContext(name).toBeFalse();
    }
  });

  it("tells the student why a phone number is refused", () => {
    expect(displayNameProblem("9876543210")).toBe(PLACEHOLDER_NAME_MESSAGE);
    expect(displayNameProblem("Asha Rao")).toBeNull();
  });
});