import { useAuth } from "./useAuth";
import { useBillingDetailsQuery } from "./useBillingDetails";
import { isIndianState } from "./indianLocationsData";
import {needsTeacherInvoiceProfile} from "./teacherInvoiceGate";

// The teacher owner confirms invoice details. Student accounts retain the state prompt.
export const useBillingStateRequired = (): boolean => {
  const { authState } = useAuth();
  const applies =
    authState.type === "authenticated" &&
    (authState.user.role === "student" || authState.user.role === "teacher") &&
    !authState.impersonatorAdminId;
  const { data, isSuccess } = useBillingDetailsQuery({ enabled: applies });
  if (!applies || !isSuccess) return false;
  if(authState.type==="authenticated" && authState.user.role==="teacher"){
    return needsTeacherInvoiceProfile({
      owner:authState.user.teacherRole!=="manager",
      ready:!!data?.invoiceReady,
      required:!!data?.invoiceProfileRequired,
      hasState:isIndianState(data?.billingDetails?.state)
    });
  }
  return !isIndianState(data?.billingDetails?.state);
};