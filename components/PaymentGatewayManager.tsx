import React, { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertTriangle, CreditCard, Loader2 } from "lucide-react";
import { RadioGroup, RadioGroupItem } from "./RadioGroup";
import { Button } from "./Button";
import { Badge } from "./Badge";
import { Skeleton } from "./Skeleton";
import { getAdminPaymentGateway } from "../endpoints/admin/settings/payment-gateway_GET.schema";
import { postAdminPaymentGateway } from "../endpoints/admin/settings/payment-gateway_POST.schema";
import type { CheckoutGateway } from "../helpers/checkoutGateway";
import styles from "./PaymentGatewayManager.module.css";

const QUERY_KEY = ["admin", "settings", "payment-gateway"];

/** Settings > Payments: which gateway takes student one-time payments. */
export const PaymentGatewayManager: React.FC = () => {
  const queryClient = useQueryClient();
  const { data, isPending, isError, error } = useQuery({ queryKey: QUERY_KEY, queryFn: () => getAdminPaymentGateway(), refetchOnMount: true });
  const [selected, setSelected] = useState<CheckoutGateway | null>(null);

  useEffect(() => {
    if (data) setSelected(data.gateway);
  }, [data]);

  const save = useMutation({
    mutationFn: (gateway: CheckoutGateway) => postAdminPaymentGateway({ gateway }),
    onSuccess: (_, gateway) => {
      toast.success(gateway === "cashfree" ? "Student payments now go through Cashfree." : "Student payments now go through PayU.");
      queryClient.invalidateQueries({ queryKey: QUERY_KEY });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not save the setting."),
  });

  if (isPending) {
    return (
      <div className={styles.container}>
        <Skeleton style={{ height: "1.75rem", width: "16rem" }} />
        <Skeleton style={{ height: "6rem", width: "100%" }} />
        <Skeleton style={{ height: "6rem", width: "100%" }} />
      </div>
    );
  }
  if (isError || !data) {
    return (
      <div className={styles.container}>
        <p className={styles.error}>
          <AlertTriangle size={18} /> {error instanceof Error ? error.message : "Could not load the payment settings."}
        </p>
      </div>
    );
  }

  const changed = selected !== null && selected !== data.gateway;

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <CreditCard size={22} className={styles.headerIcon} />
        <div>
          <h2 className={styles.title}>Payment gateway</h2>
          <p className={styles.description}>
            Which gateway takes student payments: cart, bundles, live tests, retries and payment links. Live classes
            always use Cashfree and teacher plans always use PayU. Switching takes effect on the next checkout; orders
            already started finish on the gateway they began on.
          </p>
        </div>
      </div>

      <RadioGroup value={selected ?? ""} onValueChange={(v) => setSelected(v as CheckoutGateway)} className={styles.options} disabled={save.isPending}>
        <label htmlFor="gateway-cashfree" className={styles.option}>
          <RadioGroupItem value="cashfree" id="gateway-cashfree" />
          <div className={styles.optionBody}>
            <div className={styles.optionHead}>
              <span className={styles.optionLabel}>Cashfree</span>
              {data.gateway === "cashfree" && <Badge variant="success">In use</Badge>}
              <Badge variant={data.cashfreeMode === "not_configured" ? "warning" : "secondary"}>
                {data.cashfreeMode === "production" ? "Live keys" : data.cashfreeMode === "sandbox" ? "Sandbox keys" : "Not configured"}
              </Badge>
            </div>
            <p className={styles.optionText}>
              Reconciled every 6 hours on Transactions, refunds go back through Cashfree. App versions released before
              Cashfree checkout keep paying through PayU until students update.
            </p>
          </div>
        </label>
        <label htmlFor="gateway-payu" className={styles.option}>
          <RadioGroupItem value="payu" id="gateway-payu" />
          <div className={styles.optionBody}>
            <div className={styles.optionHead}>
              <span className={styles.optionLabel}>PayU</span>
              {data.gateway === "payu" && <Badge variant="success">In use</Badge>}
              <Badge variant={data.payuConfigured ? "secondary" : "warning"}>{data.payuConfigured ? "Configured" : "Not configured"}</Badge>
            </div>
            <p className={styles.optionText}>The previous gateway. Every app version supports it.</p>
          </div>
        </label>
      </RadioGroup>

      <div className={styles.actions}>
        <Button onClick={() => selected && save.mutate(selected)} disabled={!changed || save.isPending}>
          {save.isPending && <Loader2 size={16} className={styles.spin} />}
          {save.isPending ? "Saving..." : "Save"}
        </Button>
      </div>
    </div>
  );
};
