import React from "react";
import type { StoreAppearanceInfo } from "../endpoints/teacher/store/appearance_GET.schema";
import { useStoreAppearance } from "../helpers/useTeacherStore";
import { Button } from "./Button";
import { TeachAppLoading, TeachAppNotice } from "./TeachAppScreen";

/** Loads the website's layout, menu and footer for the settings pages that change them. */
export const StoreAppearanceLoader = ({ children }: { children: (appearance: StoreAppearanceInfo) => React.ReactNode }) => {
  const { data, isError, refetch, isFetching, isFetchedAfterMount } = useStoreAppearance();
  // The forms copy this once, so they wait for a fresh read instead of starting from an old one.
  if (data && isFetchedAfterMount) return <>{children(data)}</>;
  if (!isError) return <TeachAppLoading />;
  return (
    <TeachAppNotice alert title="This page did not load" text="Check your connection and try again.">
      <Button size="sm" variant="outline" onClick={() => refetch()} disabled={isFetching}>
        Try again
      </Button>
    </TeachAppNotice>
  );
};