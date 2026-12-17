import { schema, postBulkQuestionEdit } from "../endpoints/teacher/questions/bulk-edit_POST.schema";
import superjson from "superjson";

describe("Bulk question edit request", () => {
  const common = { packageId: 1, sourceItemId: 2, sourceSubjectId: 3, questionIds: [4, 5, 6] };
  it("accepts multiple questions for deletion", () => {
    expect(schema.safeParse({ ...common, action: "delete" }).success).toBeTrue();
  });
  it("accepts moving multiple questions to another test and subject", () => {
    expect(schema.safeParse({ ...common, action: "move", targetItemId: 7, targetSubjectId: 8 }).success).toBeTrue();
  });
  it("accepts moving to an empty test with no subject yet", () => {
    expect(schema.safeParse({ ...common, action: "move", targetItemId: 7, targetSubjectId: null }).success).toBeTrue();
  });
  it("rejects empty, duplicate, invalid and oversized selections", () => {
    for (const questionIds of [[], [4, 4], [0], [1.5], Array.from({ length: 1001 }, (_, i) => i + 1)]) {
      expect(schema.safeParse({ ...common, action: "delete", questionIds }).success).toBeFalse();
    }
  });
  it("rejects the source test as a destination", () => {
    expect(schema.safeParse({ ...common, action: "move", targetItemId: 2, targetSubjectId: 8 }).success).toBeFalse();
  });
  it("rejects missing move destination and unknown actions", () => {
    expect(schema.safeParse({ ...common, action: "move" }).success).toBeFalse();
    expect(schema.safeParse({ ...common, action: "copy" }).success).toBeFalse();
  });
  it("sends the entire selection in a single request", async () => {
    const fetchMock = spyOn(globalThis, "fetch").and.resolveTo(new Response(superjson.stringify({ count: 3 })));
    const input = { ...common, action: "delete" as const };
    expect(await postBulkQuestionEdit(input)).toEqual({ count: 3 });
    expect(fetchMock.calls.count()).toBe(1);
    expect(fetchMock.calls.mostRecent().args[0]).toBe("/_api/teacher/questions/bulk-edit");
    expect(superjson.parse(fetchMock.calls.mostRecent().args[1]!.body as string)).toEqual(input);
  });
});