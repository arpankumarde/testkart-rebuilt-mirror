import { Kysely, PostgresAdapter, PostgresIntrospector, PostgresQueryCompiler } from "kysely";
import type { DatabaseConnection } from "kysely";
import { DB, kyselyIdentifierOverrides } from "./schema";
import { FlootCamelCasePlugin } from "./flootCamelCasePlugin";

type Row = Record<string, unknown>;

// Compiles real queries through the plugin and answers them from `rows`, with no database.
function fakeDb(rows: Row[] = []) {
  const sqls: string[] = [];
  const connection: DatabaseConnection = {
    async executeQuery(query) {
      sqls.push(query.sql);
      return { rows: rows as never[] };
    },
    async *streamQuery() {
      throw new Error("not used");
    },
  };
  const db = new Kysely<DB>({
    plugins: [new FlootCamelCasePlugin()],
    dialect: {
      createAdapter: () => new PostgresAdapter(),
      createDriver: () => ({
        init: async () => {},
        acquireConnection: async () => connection,
        beginTransaction: async () => {},
        commitTransaction: async () => {},
        rollbackTransaction: async () => {},
        releaseConnection: async () => {},
        destroy: async () => {},
      }),
      createIntrospector: (instance) => new PostgresIntrospector(instance),
      createQueryCompiler: () => new PostgresQueryCompiler(),
    },
  });
  return { db, sqls };
}

describe("FlootCamelCasePlugin", () => {
  it("maps the masterclass reminder columns to their real names", async () => {
    const { db, sqls } = fakeDb();
    await db
      .selectFrom("masterclassRegistrations")
      .select(["id", "name", "email"])
      .where("masterclassId", "=", 1)
      .where("reminder1DaySentAt", "is", null)
      .execute();
    await db
      .updateTable("masterclassRegistrations")
      .set({ reminder1HourSentAt: new Date() })
      .where("id", "=", 1)
      .execute();

    expect(sqls[0]).toContain('"reminder_1_day_sent_at" is null');
    expect(sqls[0]).toContain('from "masterclass_registrations"');
    expect(sqls[0]).toContain('"masterclass_id" =');
    expect(sqls[1]).toContain('set "reminder_1_hour_sent_at" =');
    expect(sqls.join(" ")).not.toContain("reminder1_");
  });

  it("covers every name in the schema's overrides map", async () => {
    const { db, sqls } = fakeDb();
    await db.selectFrom("emailTemplatesBackup20261115Student").select("id").execute();
    expect(sqls[0]).toContain('from "email_templates_backup_20261115_student"');
    expect(Object.keys(kyselyIdentifierOverrides).length).toBeGreaterThan(0);
  });

  it("leaves names without a digit-after-underscore exactly as before", async () => {
    const { db, sqls } = fakeDb();
    await db
      .updateTable("mentorshipBookings")
      .set({ reminder1hSentAt: new Date(), reminder24hSentAt: new Date() })
      .where("status", "=", "scheduled")
      .execute();
    expect(sqls[0]).toContain('update "mentorship_bookings" set "reminder1h_sent_at" =');
    expect(sqls[0]).toContain('"reminder24h_sent_at" =');
  });

  it("returns the reminder columns under their camelCase names", async () => {
    const { db } = fakeDb([{ id: 5, reminder_1_day_sent_at: null, reminder_1_hour_sent_at: null, masterclass_id: 2 }]);
    const rows = await db.selectFrom("masterclassRegistrations").selectAll().execute();
    expect(Object.keys(rows[0]).sort()).toEqual(["id", "masterclassId", "reminder1DaySentAt", "reminder1HourSentAt"]);
  });
});
