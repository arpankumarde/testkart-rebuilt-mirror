import { Kysely, DummyDriver, PostgresAdapter, PostgresIntrospector, PostgresQueryCompiler, type DatabaseConnection, type CompiledQuery, type QueryResult } from "kysely";
import type { DB } from "./schema";
import { getOwnWebsiteFee } from "./ownWebsiteFee";

describe("fee on the teacher's own website", () => {
  async function feeFor(input: { plan?: string; websiteAppRate?: string | null; expired?: boolean }) {
    class FixtureDriver extends DummyDriver {
      async acquireConnection(): Promise<DatabaseConnection> {
        return {
          async executeQuery<R>(query: CompiledQuery): Promise<QueryResult<R>> {
            let rows: unknown[] = [];
            if (query.sql.includes('from "teacherEducationFeeAgreements"') && input.websiteAppRate !== undefined) {
              rows = [{ marketplaceRate: "18", websiteAppRate: input.websiteAppRate, expiryMode: input.expired ? "date" : "none", expiresAt: input.expired ? new Date("2020-02-01") : null, subscriptionId: null, createdAt: new Date("2020-01-01"), websiteApproved: true, appApproved: false }];
            } else if (query.sql.includes('from "teacherSubscriptions"') && input.plan) {
              rows = [{ name: input.plan, catalogVersion: 2 }];
            }
            return { rows: rows as R[] };
          },
          async *streamQuery<R>(): AsyncIterableIterator<QueryResult<R>> {}
        };
      }
    }
    const query = new Kysely<DB>({ dialect: {
      createAdapter: () => new PostgresAdapter(),
      createDriver: () => new FixtureDriver(),
      createIntrospector: db => new PostgresIntrospector(db),
      createQueryCompiler: () => new PostgresQueryCompiler(),
    } });
    try {
      return await getOwnWebsiteFee(5, query);
    } finally { await query.destroy(); }
  }

  it("is the Business website rate on the Business plan", async () => {
    expect(await feeFor({ plan: "Business" })).toBe(10);
  });
  it("leaves older and free plans on the marketplace fee", async () => {
    expect(await feeFor({ plan: "Individual" })).toBeNull();
    expect(await feeFor({})).toBeNull();
  });
  it("uses an active agreed rate on any plan, including zero", async () => {
    expect(await feeFor({ plan: "Individual", websiteAppRate: "0.00" })).toBe(0);
    expect(await feeFor({ plan: "Business", websiteAppRate: "7.50" })).toBe(7.5);
  });
  it("ignores an agreement that expired or names no website rate", async () => {
    expect(await feeFor({ plan: "Individual", websiteAppRate: "0.00", expired: true })).toBeNull();
    expect(await feeFor({ plan: "Business", websiteAppRate: null })).toBe(10);
  });
});
