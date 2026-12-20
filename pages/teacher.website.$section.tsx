import { StoreTransactions } from "../components/StoreTransactions";
import { TeachFormManager } from "../components/TeachFormManager";
import React from "react";
import { Link, useParams } from "react-router-dom";
import type { StoreInfo } from "../endpoints/teacher/store/info_GET.schema";
import type { TeacherStoreOverview } from "../endpoints/teacher/store_GET.schema";
import { useStoreInfo } from "../helpers/useTeacherStore";
import { Button } from "../components/Button";
import { StoreContactSection } from "../components/StoreContactSection";
import { StoreDomainSection } from "../components/StoreDomainSection";
import { StoreFooterSection } from "../components/StoreFooterSection";
import { StoreLayoutSection } from "../components/StoreLayoutSection";
import { StoreNavigationSection } from "../components/StoreNavigationSection";
import { StorePagesSection } from "../components/StorePagesSection";
import { StoreThemeSection } from "../components/StoreThemeSection";
import { StoreTrackingSection } from "../components/StoreTrackingSection";
import {
  TeachAppAddressPanel,
  TeachAppLoading,
  TeachAppLockedPanel,
  TeachAppNotice,
  TeachAppScreen,
} from "../components/TeachAppScreen";

const OVERVIEW = "/teacher/website";

type InfoSection = React.ComponentType<{ info: StoreInfo }>;

/** Domain reads the store itself; the others all edit the same website details. */
const SECTIONS = new Map<string, { title: string; Section: InfoSection | null; wide?: boolean }>([
  ["domain", { title: "Domain", Section: null }],
  ["theme", { title: "Theme", Section: StoreThemeSection }],
  ["layouts", { title: "Content layouts", Section: StoreLayoutSection, wide: true }],
  ["navigation", { title: "Header and navigation", Section: StoreNavigationSection }],
  ["footer", { title: "Footer", Section: StoreFooterSection }],
  ["pages", { title: "Legal pages", Section: StorePagesSection }],
  ["contact", { title: "Contact details", Section: StoreContactSection }],
  ["tracking", { title: "Tracking and ads", Section: StoreTrackingSection }],
]);

const WithInfo = ({ title, Section }: { title: string; Section: InfoSection }) => {
  const { data, isError, refetch, isFetching } = useStoreInfo();
  if (data) return <Section info={data} />;
  if (!isError) return <TeachAppLoading />;
  return (
    <TeachAppNotice alert title={`${title} did not load`} text="Check your connection and try again.">
      <Button size="sm" variant="outline" onClick={() => refetch()} disabled={isFetching}>
        Try again
      </Button>
    </TeachAppNotice>
  );
};

const SectionBody = ({ data, title, Section }: { data: TeacherStoreOverview; title: string; Section: InfoSection | null }) => {
  const { store } = data;
  if (store?.state === "suspended") return <TeachAppAddressPanel store={store} />;
  if (!data.eligible) return <TeachAppLockedPanel />;
  if (!store) {
    return (
      <TeachAppNotice title="Create your website first" text="Choose a name for your website, then come back to set this up.">
        <Button asChild>
          <Link to={OVERVIEW}>Create website</Link>
        </Button>
      </TeachAppNotice>
    );
  }
  if (!Section) {
    return <StoreDomainSection handle={store.handle} domain={data.domain} subdomainEnabled={store.subdomainEnabled} canChange />;
  }
  return <WithInfo title={title} Section={Section} />;
};

const TeachAppSectionPage: React.FC = () => {
  const { section = "" } = useParams<{ section: string }>();
  const found = SECTIONS.get(section);
  if(section==="forms")return (
    <TeachAppScreen title="Forms">
      {({store})=>store?.state==="live"
        ? <TeachFormManager key={store.handle} handle={store.handle} host={store.host}/>
        : <TeachAppNotice title="A live website is required" text="Activate your TeachApp website to create forms."/>}
    </TeachAppScreen>
  );
  if(section==="transactions")return (
    <TeachAppScreen title="Transactions" wide>
      {({store})=>store?.state==="live"
        ? <StoreTransactions key={store.handle} handle={store.handle}/>
        : <TeachAppNotice title="A live website is required" text="Transactions are available while your TeachApp website is active.">
            <Link to={OVERVIEW}>Website overview</Link>
          </TeachAppNotice>}
    </TeachAppScreen>
  );

  return (
    <TeachAppScreen key={section} title={found?.title ?? "Page not found"} wide={found?.wide}>
      {(data) =>
        found ? (
          <SectionBody data={data} title={found.title} Section={found.Section} />
        ) : (
          <TeachAppNotice title="This page does not exist">
            <Button asChild size="sm" variant="outline">
              <Link to={OVERVIEW}>Back to Overview</Link>
            </Button>
          </TeachAppNotice>
        )
      }
    </TeachAppScreen>
  );
};

export default TeachAppSectionPage;