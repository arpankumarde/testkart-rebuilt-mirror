import { FlootCamelCasePlugin } from "./flootCamelCasePlugin";
import { mapFeeOverviewRow, type FeeOverviewDbRow } from "./adminFeeOverviewRow";

const free = {
  teacher_id: 42, name: "Example teacher", plan: "Free", catalog_version: 1,
  end_date: new Date("2027-01-10T00:00:00Z"), standard: "28.00", account_override: null,
  subscription_override: "10.00", is_trial: true, trial_note: "Example trial",
  agreement_marketplace: null, agreement_website: null, agreement_note: null, agreement_date: null,
};
async function throughPlugin(row: Record<string, unknown>) {
  const plugin = new FlootCamelCasePlugin();
  const result = await plugin.transformResult({ result: { rows: [row] }, queryId: { queryId: "fee-overview-test" } });
  return mapFeeOverviewRow(result.rows[0] as FeeOverviewDbRow);
}
describe("fee overview database row mapping", () => {
  it("keeps the teacher ID needed by the editor and a Free teacher's recorded trial rate", async () => {
    const row = await throughPlugin(free);
    expect(row.teacherId).toBe(42);
    expect(row.rates.standard).toBe(28);
    expect(row.rates.effective).toBe(10);
    expect(row.rates.source).toBe("Trial agreement");
    expect(row.isTrial).toBeTrue();
    expect(row.trialNote).toBe("Example trial");
  });
  it("preserves a zero recorded fee", async () => {
    const row = await throughPlugin({ ...free, subscription_override: "0.00", is_trial: false });
    expect(row.rates.effective).toBe(0);
  });
  it("shows a Free teacher's account-level recorded rate", async () => {
    const row = await throughPlugin({ ...free, account_override: "18.00", subscription_override: null, is_trial: false });
    expect(row.rates.effective).toBe(18);
    expect(row.rates.source).toBe("Account agreement");
  });
  it("retains separately recorded education agreements without replacing current recorded rates", async () => {
    const row = await throughPlugin({ ...free, catalog_version: null, end_date: null, standard: null,
      subscription_override: null, is_trial: false, agreement_marketplace: "12.50", agreement_website: "0.00",
      agreement_note: "Example documentation", agreement_date: new Date("2026-12-25T00:00:00Z") });
    expect(row.rates.effective).toBe(28);
    expect(row.agreement?.marketplace).toBe(12.5);
    expect(row.agreement?.websiteApp).toBe(0);
    expect(row.agreement?.note).toBe("Example documentation");
  });
});