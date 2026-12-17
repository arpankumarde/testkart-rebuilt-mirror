import { Kysely, DummyDriver, PostgresAdapter, PostgresIntrospector, PostgresQueryCompiler, type DatabaseConnection, type CompiledQuery, type QueryResult } from "kysely";
import type { DB } from "./schema";
import { getFixedPriceEducationMarketplaceFee, getLiveLessonMarketplaceFee, getOrdinaryTestSeriesMarketplaceFee, getOrdinaryEducationBundleMarketplaceFee } from "./fixedPriceEducationMarketplaceFee";

describe("teacher-level ordinary education marketplace agreement", () => {
  function fixture(rate: string | null, expiresAt: Date | null = null) {
    const executed: string[] = [];
    class FixtureDriver extends DummyDriver {
      async acquireConnection(): Promise<DatabaseConnection> {
        return {
          async executeQuery<R>(query: CompiledQuery): Promise<QueryResult<R>> {
            executed.push(query.sql);
            let rows: unknown[] = [];
            if (query.sql.includes('from "teacherEducationFeeAgreements"')) {
              rows = rate == null ? [] : [{ marketplaceRate: rate, websiteAppRate: null, expiryMode: expiresAt ? "date" : "none", expiresAt, subscriptionId: null, createdAt: new Date("2020-01-01"), websiteApproved: false, appApproved: false }];
            } else if (query.sql.includes('from "mockTests"')) {
              expect(query.sql).toContain('not exists');
              expect(query.sql).toContain('"liveTests"."mockTestId" = "mockTests"."id"');
              rows = query.parameters[0] === 99 ? [] : [{ id: query.parameters[0] }];
            } else if (query.sql.includes('from "courseBundleItems"')) {
              rows = [{ itemType: "course", courseId: 1, digitalProductId: null, mockTestId: null, existingCourse: 1, existingProduct: null, testTeacher: null },
                { itemType: "test", courseId: null, digitalProductId: null, mockTestId: query.parameters[0] === 98 ? 99 : 2, existingCourse: null, existingProduct: null, testTeacher: 5 }];
            } else if (query.sql.includes('from "teachers"')) {
              rows = [{ platformFeeOverride: null }];
            } else if (query.sql.includes('from "teacherSubscriptions"')) {
              rows = [{ platformFeeOverride: null, platformFeePercentage: "25" }];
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
    return { query, executed };
  }
  it("uses one agreement across eligible catalogue types and lessons", async () => {
    const { query } = fixture("18");
    try {
      expect(await getFixedPriceEducationMarketplaceFee("course", 5, query)).toBe(18);
      expect(await getFixedPriceEducationMarketplaceFee("digital_product", 5, query)).toBe(18);
      expect(await getOrdinaryTestSeriesMarketplaceFee(2, 5, query)).toBe(18);
      expect(await getOrdinaryEducationBundleMarketplaceFee(6, 5, query)).toBe(18);
      expect(await getLiveLessonMarketplaceFee(5, query)).toBe(18);
    } finally { await query.destroy(); }
  });
  it("does not consult the agreement for excluded test or bundle records", async () => {
    const { query, executed } = fixture("0");
    try {
      expect(await getOrdinaryTestSeriesMarketplaceFee(99, 5, query)).toBe(25);
      expect(await getOrdinaryEducationBundleMarketplaceFee(98, 5, query)).toBe(25);
      expect(executed.some(sql => sql.includes('"teacherEducationFeeAgreements"'))).toBeFalse();
    } finally { await query.destroy(); }
  });
  it("uses the current plan rate when the agreement is absent or expired", async () => {
    const absent = fixture(null);
    const expired = fixture("18", new Date("2020-02-01"));
    const zero = fixture("0");
    try {
      expect(await getOrdinaryTestSeriesMarketplaceFee(2, 5, absent.query)).toBe(25);
      expect(await getLiveLessonMarketplaceFee(5, expired.query)).toBe(25);
      expect(await getOrdinaryEducationBundleMarketplaceFee(6, 5, zero.query)).toBe(0);
    } finally { await Promise.all([absent.query.destroy(), expired.query.destroy(), zero.query.destroy()]); }
  });
});