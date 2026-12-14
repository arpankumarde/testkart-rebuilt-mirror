import { schema as submissionSchema } from "../endpoints/contact/submit_POST.schema";
import { schema as listSchema } from "../endpoints/admin/contact-submissions/list_GET.schema";

describe("White-label enquiry source", () => {
  const base = { name: "Sample Academy", email: "teacher@example.com", message: "Interested in a branded learning website." };
  it("accepts tagged white-label requests", () => {
    expect(submissionSchema.parse({ ...base, source: "white-label" }).source).toBe("white-label");
  });
  it("keeps standard contact submissions valid without a source", () => {
    expect(submissionSchema.parse(base).source).toBeUndefined();
  });
  it("rejects invalid source tags", () => {
    expect(submissionSchema.safeParse({ ...base, source: "other" }).success).toBeFalse();
  });
  it("accepts white-label or general filters without changing the status filter", () => {
    const result = listSchema.parse({ source: "white-label", status: "new" });
    expect(result.source).toBe("white-label");
    expect(result.status).toBe("new");
    expect(listSchema.parse({ source: "general" }).source).toBe("general");
    expect(listSchema.parse({}).source).toBeUndefined();
  });
});
