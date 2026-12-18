import { Kysely, DummyDriver, PostgresAdapter, PostgresIntrospector, PostgresQueryCompiler, sql } from "kysely";
import {hasSaleHold} from "./teacherSaleHold";
import { buildTeacherSaleSettlementSql,buildTeacherAvailableBalanceSql,buildTeacherNetEarningsSql } from "./teacherEarningsSql";

// Compile both SQL entry points without connecting to a wallet or issuing a payout.
const compiler = new Kysely<{}>({dialect:{
  createAdapter:()=>new PostgresAdapter(),
  createDriver:()=>new DummyDriver(),
  createIntrospector:db=>new PostgresIntrospector(db),
  createQueryCompiler:()=>new PostgresQueryCompiler()
}});
describe("Teacher sale settlement",()=>{
  it("holds through the instant before the 24-hour boundary and releases at equality",()=>{
    const query=buildTeacherSaleSettlementSql(42).compile(compiler);
    expect(query.sql.includes("THEN (CASE WHEN e.order_id IS NULL THEN e.sold_at ELSE payment.paid_at END) ELSE")).toBeTrue();
    expect(query.parameters.includes("2026-12-29T00:00:00+05:30")).toBeTrue();
    expect(query.parameters.includes(24)).toBeTrue();
    expect(query.sql.includes("release_at <= statement_timestamp()")).toBeTrue();
    expect(query.sql.includes("release_at IS NULL OR release_at > statement_timestamp()")).toBeTrue();
    expect(query.parameters.includes(42)).toBeTrue();
  });
  it("does not label earlier payments as held in exports",()=>{
    expect(hasSaleHold("2026-12-28T23:59:59.999+05:30")).toBeFalse();
    expect(hasSaleHold("2026-12-30T00:00:00+05:30")).toBeTrue();
    expect(hasSaleHold(null)).toBeFalse();
  });
  it("excludes refunds and checks both catalogue and earned live sales",()=>{
    const query=buildTeacherSaleSettlementSql(42).compile(compiler).sql;
    expect(query.includes("payment.status='completed' AND payment.refunded_at IS NULL")).toBeTrue();
    expect(query.includes("order_id, sold_at FROM")).toBeTrue();
    expect(query.includes("sessions")).toBeTrue();
  });
  it("uses released earnings for the dashboard while keeping full sales in reports",()=>{
    const wallet=buildTeacherAvailableBalanceSql(sql.ref("teachers.id")).compile(compiler);
    expect(wallet.sql.includes("SELECT released FROM")).toBeTrue();
    expect(wallet.parameters.includes("pending")).toBeTrue();
    expect(buildTeacherNetEarningsSql(42).compile(compiler).sql.includes("release_at")).toBeFalse();
  });
});