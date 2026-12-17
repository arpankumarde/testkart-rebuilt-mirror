import React, { useState } from "react";
import { Helmet } from "react-helmet";
import { Button } from "../components/Button";
import { ConsolePageHeader } from "../components/ConsolePageHeader";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../components/Tabs";
import { AdminSubscriptionBilling } from "../components/AdminSubscriptionBilling";
import { AdminSubscriptionPlansManager } from "../components/AdminSubscriptionPlansManager";
import { AdminPromoCodesManager } from "../components/AdminPromoCodesManager";
import { AdminIntroOffers } from "../components/AdminIntroOffers";
import { AdminSubscriptionRateOverview } from "../components/AdminSubscriptionRateOverview";
import { AdminEducationFeeAgreementDialog } from "../components/AdminEducationFeeAgreementDialog";
import { useListUrlParams } from "../helpers/useListUrlParams";
import styles from "./admin.subscriptions.module.css";

const LIST_FILTERS = ["expiring-7d"] as const;
const TABS = ["people", "rates", "offers", "plans", "promo-codes", "trials", "business", "other"] as const;

const AdminSubscriptionsPage: React.FC = () => {
  const [isAgreementOpen, setIsAgreementOpen] = useState(false);
  const { read } = useListUrlParams();
  /* The Overview's "expiring soon" tile links here with ?filter=expiring-7d. */
  const expiringLink = read<(typeof LIST_FILTERS)[number] | "none">("filter", LIST_FILTERS, "none") === "expiring-7d";
  /* Retain sensible destinations for old bookmarks, without retaining the old tools. */
  const requestedTab = read<(typeof TABS)[number]>("tab", TABS, "people");
  const initialTab = requestedTab === "trials" || requestedTab === "other" ? "rates" : requestedTab === "business" ? "people" : requestedTab;

  return (
    <>
      <Helmet>
        <title>Subscriptions - Testkart Admin</title>
        <meta name="description" content="Teacher subscriptions, renewals and payments on Testkart." />
      </Helmet>
      <div className={styles.page}>
        <ConsolePageHeader title="Subscriptions">
          <Button variant="outline" onClick={() => setIsAgreementOpen(true)}>
            Set custom fee
          </Button>
        </ConsolePageHeader>

        <AdminEducationFeeAgreementDialog open={isAgreementOpen} onOpenChange={setIsAgreementOpen} />

        <Tabs defaultValue={initialTab} className={styles.tabsContainer}>
          <TabsList className={styles.tabsList}>
            <TabsTrigger value="people">Subscriptions</TabsTrigger>
            <TabsTrigger value="rates">Fee overview</TabsTrigger>
            <TabsTrigger value="plans">Plans</TabsTrigger>
            <TabsTrigger value="promo-codes">Promo codes</TabsTrigger>
            <TabsTrigger value="offers">First-month offers</TabsTrigger>
          </TabsList>

          <TabsContent value="people" className={styles.tabContent}>
            <AdminSubscriptionBilling initialFilter={expiringLink ? "due" : "active"} />
          </TabsContent>

          <TabsContent value="rates" className={styles.tabContent}>
            <AdminSubscriptionRateOverview />
          </TabsContent>

          <TabsContent value="plans" className={styles.tabContent}>
            <AdminSubscriptionPlansManager />
          </TabsContent>

          <TabsContent value="promo-codes" className={styles.tabContent}>
            <AdminPromoCodesManager />
          </TabsContent>

          <TabsContent value="offers" className={styles.tabContent}>
            <AdminIntroOffers />
          </TabsContent>
        </Tabs>
      </div>
    </>
  );
};

export default AdminSubscriptionsPage;
