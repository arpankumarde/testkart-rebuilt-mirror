import { Kysely, PostgresAdapter, PostgresIntrospector, PostgresQueryCompiler, type DatabaseConnection } from "kysely";
import { saveDownloadRequest } from "./downloadRequests";
import { FlootCamelCasePlugin } from "./flootCamelCasePlugin";
import type { DB } from "./schema";

/** A database that records each statement and answers from a list of canned results, in order. */
const fakeDb = (answers: Record<string, unknown>[][]) => {
  const statements: string[] = [];
  const connection: DatabaseConnection = {
    executeQuery: async (query) => {
      statements.push(query.sql);
      return { rows: (answers[statements.length - 1] ?? []) as never[] };
    },
    async *streamQuery() {},
  };
  const db = new Kysely<DB>({
    plugins: [new FlootCamelCasePlugin()],
    dialect: {
      createAdapter: () => new PostgresAdapter(),
      createIntrospector: (instance) => new PostgresIntrospector(instance),
      createQueryCompiler: () => new PostgresQueryCompiler(),
      createDriver: () => ({
        init: async () => {},
        acquireConnection: async () => connection,
        beginTransaction: async () => {},
        commitTransaction: async () => {},
        rollbackTransaction: async () => {},
        releaseConnection: async () => {},
        destroy: async () => {},
      }),
    },
  });
  return { db, statements };
};

const save = async (answers: Record<string, unknown>[][]) => {
  const { db, statements } = fakeDb(answers);
  const result = await db
    .transaction()
    .execute((trx) => saveDownloadRequest(trx, { studentId: 7, productId: 42, message: null }));
  return { result, saved: statements.some((s) => s.startsWith("insert")), statements };
};

describe("download request queries", () => {
  let decision: typeof import("./downloadDecision");
  beforeAll(async () => {
    process.env.JWT_SECRET = process.env.JWT_SECRET || "spec-only-secret";
    decision = await import("./downloadDecision");
  });

  it("is first when nobody is waiting on the note", async () => {
    const { result, saved, statements } = await save([[{ allow_download: false }], [], []]);
    expect(result).toBe("first");
    expect(saved).toBeTrue();
    expect(statements[0]).toContain("for no key update");
  });

  it("joins the open request when another student is waiting", async () => {
    const { result, saved } = await save([[{ allow_download: false }], [], [{ id: 1 }]]);
    expect(result).toBe("joined");
    expect(saved).toBeTrue();
  });

  it("starts a new request after a declined one", async () => {
    const { result, saved } = await save([[{ allow_download: false }], [{ product_id: 42, status: "declined" }], []]);
    expect(result).toBe("first");
    expect(saved).toBeTrue();
  });

  it("saves nothing when the student already asked or downloads are on", async () => {
    const asked = await save([[{ allow_download: false }], [{ product_id: 42, status: "pending" }]]);
    expect([asked.result, asked.saved]).toEqual(["already-asked", false]);
    const on = await save([[{ allow_download: true }]]);
    expect([on.result, on.saved]).toEqual(["already-on", false]);
  });

  it("settles the waiting students and finds who to email", async () => {
    const { db, statements } = fakeDb([[{ student_id: 7 }, { student_id: 8 }], [{ email: "a@example.com", name: "A" }]]);
    const ids = await db.transaction().execute((trx) => decision.settleDownloadRequests(trx, 42, "approved"));
    expect(ids).toEqual([7, 8]);
    expect(await decision.decisionRecipientsQuery(db, 42, ids).execute()).toEqual([{ email: "a@example.com", name: "A" }]);
    expect(statements[1]).toContain("email_bounced_at");
  });
});