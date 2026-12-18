export function needsTeacherInvoiceProfile(v:{owner:boolean;ready:boolean;required:boolean;hasState:boolean}){
  return v.owner && !v.ready && (v.required || !v.hasState);
}