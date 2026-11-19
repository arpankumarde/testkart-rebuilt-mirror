import React, { useState } from "react";
import { Helmet } from "react-helmet";
import { Button } from "../components/Button";
import { ConsolePageHeader } from "../components/ConsolePageHeader";
import { StartTrialDialog } from "../components/StartTrialDialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "../components/Tabs";
import { AdminSubscriptionBilling } from "../components/AdminSubscriptionBilling";
import { AdminActiveTrials } from "../components/AdminActiveTrials";
import { AdminTrialHistory } from "../components/AdminTrialHistory";
import { AdminSubscriptionPlansManager } from "../components/AdminSubscriptionPlansManager";
import { AdminPromoCodesManager } from "../components/AdminPromoCodesManager";
import { useListUrlParams } from "../helpers/useListUrlParams";
import styles from "./admin.subscriptions.module.css";

const LIST_FILTERS = ["expiring-7d"] as const;

const AdminSubscriptionsPage: React.FC = () => {
  const [isStartTrialOpen, setIsStartTrialOpen] = useState(false);
  const { read } = useListUrlParams();
  /* The Overview's "expiring soon" tile links here with ?filter=expiring-7d. */
  const expiringLink = read<(typeof LIST_FILTERS)[number] | "none">("filter", LIST_FILTERS, "none") === "expiring-7d";

  return (
    <>
      <Helmet>
        <title>Subscriptions - Testkart Admin</title>
        <meta name="description" content="Teacher subscriptions, renewals and payments on Testkart." />
      </Helmet>
      <div className={styles.page}>
        <ConsolePageHeader title="Subscriptions">
          <Button variant="outline" onClick={() => setIsStartTrialOpen(true)}>
            Start a trial
          </Button>
        </ConsolePageHeader>

        <StartTrialDialog open={isStartTrialOpen} onOpenChange={setIsStartTrialOpen} />

        <Tabs defaultValue="people" className={styles.tabsContainer}>
          <TabsList className={styles.tabsList}>
            <TabsTrigger value="people">People</TabsTrigger>
            <TabsTrigger value="trials">Trials</TabsTrigger>
            <TabsTrigger value="plans">Plans</TabsTrigger>
            <TabsTrigger value="promo-codes">Promo codes</TabsTrigger>
          </TabsList>

          <TabsContent value="people" className={styles.tabContent}>
            <AdminSubscriptionBilling initialFilter={expiringLink ? "due" : "active"} />
          </TabsContent>

          <TabsContent value="trials" className={styles.tabContent}>
            <AdminActiveTrials />
            <AdminTrialHistory />
          </TabsContent>

          <TabsContent value="plans" className={styles.tabContent}>
            <AdminSubscriptionPlansManager />
          </TabsContent>

          <TabsContent value="promo-codes" className={styles.tabContent}>
            <AdminPromoCodesManager />
          </TabsContent>
        </Tabs>
      </div>
    </>
  );
};

export default AdminSubscriptionsPage;
