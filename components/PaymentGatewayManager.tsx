import React, { useEffect, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertTriangle, CreditCard, Globe, Loader2, Smartphone, Video } from "lucide-react";
import { RadioGroup, RadioGroupItem } from "./RadioGroup";
import { Button } from "./Button";
import { Badge } from "./Badge";
import { Skeleton } from "./Skeleton";
import { getAdminPaymentGateway, type OutputType } from "../endpoints/admin/settings/payment-gateway_GET.schema";
import { postAdminPaymentGateway } from "../endpoints/admin/settings/payment-gateway_POST.schema";
import type { CheckoutGateway, CheckoutPlatform } from "../helpers/checkoutGateway";
import styles from "./PaymentGatewayManager.module.css";

const QUERY_KEY = ["admin", "settings", "payment-gateway"];

type GatewayTarget = CheckoutPlatform | "live";

const PLATFORMS: { platform: GatewayTarget; label: string; icon: React.ReactNode; cashfreeNote: string; payuNote: string }[] = [
  {
    platform: "web",
    label: "Website",
    icon: <Globe size={18} />,
    cashfreeNote: "Opens as a payment window over the page.",
    payuNote: "Takes the student to PayU's page and back.",
  },
  {
    platform: "app",
    label: "Mobile app",
    icon: <Smartphone size={18} />,
    cashfreeNote: "App versions released before Cashfree checkout keep paying through PayU until students update.",
    payuNote: "Every app version supports it.",
  },
  {
    platform: "live",
    label: "Live classes (website)",
    icon: <Video size={18} />,
    cashfreeNote: "Opens as a payment window over the page. 1:1 packages renew by autopay.",
    payuNote:
      "Takes the student to PayU's page and back. 1:1 packages renew by PayU autopay, set up with the first payment. The app keeps Cashfree for live classes.",
  },
];

type GatewayStatus = Pick<OutputType, "cashfreeMode" | "payuConfigured">;

const PlatformGateway: React.FC<{
  platform: GatewayTarget;
  label: string;
  icon: React.ReactNode;
  cashfreeNote: string;
  payuNote: string;
  current: CheckoutGateway;
  status: GatewayStatus;
}> = ({ platform, label, icon, cashfreeNote, payuNote, current, status }) => {
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<CheckoutGateway>(current);

  useEffect(() => setSelected(current), [current]);

  const save = useMutation({
    mutationFn: (gateway: CheckoutGateway) => postAdminPaymentGateway({ platform, gateway }),
    onSuccess: (_, gateway) => {
      toast.success(`${label} payments now go through ${gateway === "cashfree" ? "Cashfree" : "PayU"}.`);
      queryClient.invalidateQueries({ queryKey: QUERY_KEY });
    },
    onError: (e) => toast.error(e instanceof Error ? e.message : "Could not save the setting."),
  });

  const id = (gateway: CheckoutGateway) => `gateway-${platform}-${gateway}`;

  return (
    <section className={styles.platform}>
      <h3 className={styles.platformTitle}>
        {icon} {label}
      </h3>
      <RadioGroup value={selected} onValueChange={(v) => setSelected(v as CheckoutGateway)} className={styles.options} disabled={save.isPending}>
        <label htmlFor={id("cashfree")} className={styles.option}>
          <RadioGroupItem value="cashfree" id={id("cashfree")} />
          <div className={styles.optionBody}>
            <div className={styles.optionHead}>
              <span className={styles.optionLabel}>Cashfree</span>
              {current === "cashfree" && <Badge variant="success">In use</Badge>}
              <Badge variant={status.cashfreeMode === "not_configured" ? "warning" : "secondary"}>
                {status.cashfreeMode === "production" ? "Live keys" : status.cashfreeMode === "sandbox" ? "Sandbox keys" : "Not configured"}
              </Badge>
            </div>
            <p className={styles.optionText}>{cashfreeNote}</p>
          </div>
        </label>
        <label htmlFor={id("payu")} className={styles.option}>
          <RadioGroupItem value="payu" id={id("payu")} />
          <div className={styles.optionBody}>
            <div className={styles.optionHead}>
              <span className={styles.optionLabel}>PayU</span>
              {current === "payu" && <Badge variant="success">In use</Badge>}
              <Badge variant={status.payuConfigured ? "secondary" : "warning"}>{status.payuConfigured ? "Configured" : "Not configured"}</Badge>
            </div>
            <p className={styles.optionText}>{payuNote}</p>
          </div>
        </label>
      </RadioGroup>
      <div className={styles.actions}>
        <Button onClick={() => save.mutate(selected)} disabled={selected === current || save.isPending}>
          {save.isPending && <Loader2 size={16} className={styles.spin} />}
          {save.isPending ? "Saving..." : `Save ${label.toLowerCase()}`}
        </Button>
      </div>
    </section>
  );
};

/** Settings > Payments: which gateway takes student one-time payments (website, app) and live class payments (website). */
export const PaymentGatewayManager: React.FC = () => {
  const { data, isPending, isError, error } = useQuery({ queryKey: QUERY_KEY, queryFn: () => getAdminPaymentGateway(), refetchOnMount: true });

  if (isPending) {
    return (
      <div className={styles.container}>
        <Skeleton style={{ height: "1.75rem", width: "16rem" }} />
        <Skeleton style={{ height: "10rem", width: "100%" }} />
        <Skeleton style={{ height: "10rem", width: "100%" }} />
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

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <CreditCard size={22} className={styles.headerIcon} />
        <div>
          <h2 className={styles.title}>Payment gateway</h2>
          <p className={styles.description}>
            Which gateway takes student payments: cart, bundles, live tests, retries and payment links, set separately
            for the website and the app, and live classes (1:1 trials and packages, live courses) on the website.
            Teacher plans always use PayU. Switching takes effect on the next checkout; orders already started finish on
            the gateway they began on.
          </p>
        </div>
      </div>

      {PLATFORMS.map((p) => (
        <PlatformGateway
          key={p.platform}
          {...p}
          current={p.platform === "live" ? data.liveGateway : data.gateways[p.platform]}
          status={data}
        />
      ))}
    </div>
  );
};
