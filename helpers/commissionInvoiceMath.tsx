export function splitInclusiveCommission(commissionPaise: number, intraState: boolean) {
  if (!Number.isSafeInteger(commissionPaise) || commissionPaise <= 0) throw new Error("Invalid commission amount");
  const taxablePaise = Math.round(commissionPaise * 100 / 118);
  const taxPaise = commissionPaise - taxablePaise;
  const cgstPaise = intraState ? Math.floor(taxPaise / 2) : 0;
  const sgstPaise = intraState ? taxPaise - cgstPaise : 0;
  return { taxablePaise, cgstPaise, sgstPaise, igstPaise: intraState ? 0 : taxPaise };
}
export function indianFinancialYear(date: Date) {
  const parts = new Intl.DateTimeFormat("en-GB",{timeZone:"Asia/Kolkata",year:"numeric",month:"numeric"}).formatToParts(date);
  const year = Number(parts.find(p=>p.type==="year")?.value);
  const month = Number(parts.find(p=>p.type==="month")?.value);
  const start = month >= 4 ? year : year - 1;
  return String(start).slice(-2) + String(start + 1).slice(-2);
}
export const commissionInvoiceNumber = (fy: string, sequence: number) => {
  if (!/^\d{4}$/.test(fy) || !Number.isInteger(sequence) || sequence < 1 || sequence > 999999) throw new Error("Invalid invoice sequence");
  return "TKC/" + fy + "/" + String(sequence).padStart(6,"0");
};
