import React from "react";
import { ShareAssetDialog } from "./ShareAssetDialog";
import { buildWebsiteAssetUrl, TEACHER_CONSOLE_SHARE_CAMPAIGN, type TeacherAssetKind } from "../helpers/shareLinks";
import { useTeacherSiteHost } from "../helpers/useTeacherStore";

interface TeacherShareDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  kind: TeacherAssetKind;
  /** The item's slug. */
  handle: string;
  title: string;
  /** False for a live test that is over, which the teacher's own website no longer opens. */
  onWebsite?: boolean;
}

/** Sharing from the teacher console: the item's page on the teacher's own website, or on Testkart when it has none there. */
export const TeacherShareDialog: React.FC<TeacherShareDialogProps> = ({ onWebsite = true, ...item }) => {
  const host = useTeacherSiteHost();
  return (
    <ShareAssetDialog
      {...item}
      campaign={TEACHER_CONSOLE_SHARE_CAMPAIGN}
      sharer="owner"
      websiteUrl={host && onWebsite ? buildWebsiteAssetUrl(host, item.kind, item.handle) : undefined}
    />
  );
};