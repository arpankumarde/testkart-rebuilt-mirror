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
import { AdminBusinessApplications } from "../components/AdminBusinessApplications";
import { AdminIntroOffers } from "../components/AdminIntroOffers";
import { useListUrlParams } from "../helpers/useListUrlParams";
import styles from "./admin.subscriptions.module.css";

const LIST_FILTERS = ["expiring-7d"] as const;
const TABS = ["people", "trials", "offers", "plans", "promo-codes", "business"] as const;

const AdminSubscriptionsPage: React.FC = () => {
  const [isStartTrialOpen, setIsStartTrialOpen] = useState(false);
  const { read } = useListUrlParams();
  /* The Overview's "expiring soon" tile links here with ?filter=expiring-7d. */
  const expiringLink = read<(typeof LIST_FILTERS)[number] | "none">("filter", LIST_FILTERS, "none") === "expiring-7d";
  /* The Business application email links here with ?tab=business. */
  const initialTab = read<(typeof TABS)[number]>("tab", TABS, "people");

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

        <Tabs defaultValue={initialTab} className={styles.tabsContainer}>
          <TabsList className={styles.tabsList}>
            <TabsTrigger value="people">People</TabsTrigger>
            <TabsTrigger value="trials">Trials</TabsTrigger>
            <TabsTrigger value="offers">First-month offers</TabsTrigger>
            <TabsTrigger value="plans">Plans</TabsTrigger>
            <TabsTrigger value="promo-codes">Promo codes</TabsTrigger>
            <TabsTrigger value="business">Business applications</TabsTrigger>
          </TabsList>

          <TabsContent value="people" className={styles.tabContent}>
            <AdminSubscriptionBilling initialFilter={expiringLink ? "due" : "active"} />
          </TabsContent>

          <TabsContent value="trials" className={styles.tabContent}>
            <AdminActiveTrials />
            <AdminTrialHistory />
          </TabsContent>

          <TabsContent value="offers" className={styles.tabContent}>
            <AdminIntroOffers />
          </TabsContent>

          <TabsContent value="plans" className={styles.tabContent}>
            <AdminSubscriptionPlansManager />
          </TabsContent>

          <TabsContent value="promo-codes" className={styles.tabContent}>
            <AdminPromoCodesManager />
          </TabsContent>

          <TabsContent value="business" className={styles.tabContent}>
            <AdminBusinessApplications />
          </TabsContent>
        </Tabs>
      </div>
    </>
  );
};

export default AdminSubscriptionsPage;
