import React from "react";
import type { TeacherStoreOverview } from "../endpoints/teacher/store_GET.schema";
import { StoreNameSection } from "../components/StoreNameSection";
import { TeachAppAddressPanel, TeachAppLockedPanel, TeachAppScreen } from "../components/TeachAppScreen";

const Body = ({ data }: { data: TeacherStoreOverview }) => {
  const { store } = data;
  if (!store) return data.eligible ? <StoreNameSection store={null} suggestedName={data.suggestedName} /> : <TeachAppLockedPanel />;
  return (
    <>
      <TeachAppAddressPanel store={store} />
      {store.state !== "suspended" &&
        (data.eligible ? <StoreNameSection store={store} domain={data.domain} /> : <TeachAppLockedPanel />)}
    </>
  );
};

const TeachAppOverviewPage: React.FC = () => <TeachAppScreen title="Overview">{(data) => <Body data={data} />}</TeachAppScreen>;

export default TeachAppOverviewPage;