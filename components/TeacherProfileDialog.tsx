import React, { useEffect, useState } from "react";
import { Dialog } from "./Dialog";
import { ConsoleDialogBody, ConsoleDialogContent, ConsoleDialogHeader } from "./ConsoleDialog";
import { Badge } from "./Badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "./Tabs";
import { AdminTeacherInsights } from "./AdminTeacherInsights";
import { AdminTeacherAccountOverview } from "./AdminTeacherAccountOverview";
import { TeacherAdminView } from "../endpoints/admin/teachers/list_GET.schema";
import { BarChart3, ExternalLink, UserRound } from "lucide-react";
import { safeHttpUrl } from "../helpers/safeHttpUrl";
import styles from "./TeacherProfileDialog.module.css";

interface Props {
  teacher: TeacherAdminView | null;
  onClose: () => void;
  /* Sales contacts carry no account or verification state, so those badges
     would always read "Active" and "Not verified". */
  hideAccountStatus?: boolean;
  /* Adds the Insights tab (earnings, orders, traffic, wallet). Only for real
     teacher rows: a sales contact's id is not a teacher id. */
  showInsights?: boolean;
  showAccountOverview?: boolean;
}

type DialogTab = "overview" | "insights" | "profile";

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <h3 className={styles.sectionTitle}>{children}</h3>;
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className={styles.field}>
      <span className={styles.fieldLabel}>{label}</span>
      <span className={styles.fieldValue}>{children}</span>
    </div>
  );
}

function TagField({
  label,
  items,
  variant,
}: {
  label: string;
  items: string[];
  variant: "secondary" | "outline";
}) {
  if (items.length === 0) return null;
  return (
    <div className={styles.tagsField}>
      <span className={styles.fieldLabel}>{label}</span>
      <div className={styles.badgeList}>
        {items.map((item) => (
          <Badge key={item} variant={variant}>
            {item}
          </Badge>
        ))}
      </div>
    </div>
  );
}

function parseSocialLinks(raw: unknown): Record<string, string> {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return {};
  return raw as Record<string, string>;
}

function parseStringArray(raw: unknown): string[] {
  if (Array.isArray(raw)) {
    return raw.filter((v): v is string => typeof v === "string");
  }
  return [];
}

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}

const joinedFormatter = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "short", year: "numeric" });

function ProfileDetails({ teacher }: { teacher: TeacherAdminView }) {
  const socialLinks = parseSocialLinks(teacher.socialLinks);
  const socialEntries = Object.entries(socialLinks).filter(([, url]) => url);
  const websiteHref = safeHttpUrl(teacher.websiteUrl);
  const hasOnboarding = !!(teacher.goals || teacher.discoverySource || teacher.signupSource);

  return (
    <div className={styles.profile}>
      <section className={styles.section}>
        <SectionTitle>Contact and background</SectionTitle>
        <div className={styles.fieldGrid}>
          <Field label="Email">{teacher.email}</Field>
          <Field label="Phone">{teacher.mobileNumber || "-"}</Field>
          <Field label="Current occupation">{teacher.currentOccupation || "-"}</Field>
          <Field label="Teaching experience">{teacher.teachingExperienceLevel || "-"}</Field>
          <Field label="Location">{teacher.location || "-"}</Field>
          <Field label="Academy name">{teacher.academyName || "-"}</Field>
          <Field label="School/college">{teacher.schoolCollegeName || "-"}</Field>
          <Field label="Website">
            {websiteHref ? (
              <a href={websiteHref} target="_blank" rel="noopener noreferrer" className={styles.socialLink}>
                <ExternalLink size={14} />
                <span>{teacher.websiteUrl}</span>
              </a>
            ) : (
              teacher.websiteUrl || "-"
            )}
          </Field>
        </div>

        {teacher.tagline && <Field label="Tagline">{teacher.tagline}</Field>}

        {teacher.bio && (
          <div className={styles.field}>
            <span className={styles.fieldLabel}>Bio</span>
            <p className={styles.bioText}>{teacher.bio}</p>
          </div>
        )}
      </section>

      <section className={styles.section}>
        <SectionTitle>Teaching focus</SectionTitle>
        <TagField label="Teaching categories" items={parseStringArray(teacher.teachingCategories)} variant="secondary" />
        <TagField label="Subjects / expertise" items={parseStringArray(teacher.expertiseAreas)} variant="secondary" />
        <TagField label="Target exams" items={parseStringArray(teacher.targetExams)} variant="outline" />
        <TagField label="Content types" items={parseStringArray(teacher.productInterest)} variant="outline" />
        <TagField label="Languages" items={parseStringArray(teacher.languages)} variant="outline" />

        {socialEntries.length > 0 && (
          <div className={styles.tagsField}>
            <span className={styles.fieldLabel}>Social links</span>
            <div className={styles.socialLinks}>
              {socialEntries.map(([platform, url]) => {
                const href = safeHttpUrl(url);
                // A value that is not an http(s) link is shown as text, never as an href.
                return href ? (
                  <a key={platform} href={href} target="_blank" rel="noopener noreferrer" className={styles.socialLink}>
                    <ExternalLink size={14} />
                    <span>{platform}</span>
                  </a>
                ) : (
                  <span key={platform} className={styles.socialLink}>
                    {platform}: {String(url)}
                  </span>
                );
              })}
            </div>
          </div>
        )}
      </section>

      <section className={styles.section}>
        <SectionTitle>Onboarding details</SectionTitle>
        {teacher.goals && <Field label="Goals">{teacher.goals}</Field>}
        {teacher.discoverySource && <Field label="Discovery source">{teacher.discoverySource}</Field>}
        {teacher.signupSource && <Field label="Campaign source">{teacher.signupSource}</Field>}
        {!hasOnboarding && <p className={styles.emptyNote}>No onboarding details provided.</p>}
      </section>
    </div>
  );
}

export function TeacherProfileDialog({ teacher, onClose, hideAccountStatus = false, showInsights = false, showAccountOverview = false }: Props) {
  const isOpen = teacher !== null;
  const [tab, setTab] = useState<DialogTab>(showAccountOverview ? "overview" : "insights");

  useEffect(() => {
    if (teacher) setTab(showAccountOverview ? "overview" : "insights");
  }, [teacher?.id, showAccountOverview]);

  const meta = teacher
    ? [
        teacher.email,
        teacher.createdAt ? `Joined ${joinedFormatter.format(new Date(teacher.createdAt))}` : null,
        teacher.relationshipManagerName ? `RM: ${teacher.relationshipManagerName}` : null,
      ].filter(Boolean)
    : [];

  const header = (
    <ConsoleDialogHeader
      title={teacher?.fullName ?? "Teacher profile"}
      icon={teacher ? <span className={styles.initials}>{initialsOf(teacher.fullName)}</span> : undefined}
    >
      {teacher && (
        <>
          <p className={styles.meta}>
            {meta.map((item, index) => (
              <span key={index} className={styles.metaItem}>
                {item}
              </span>
            ))}
          </p>
          <div className={styles.statusBadges}>
            {!hideAccountStatus && (
              <>
                <Badge variant={teacher.isActive ? "success" : "destructive"}>
                  {teacher.isActive ? "Active" : "Inactive"}
                </Badge>
                <Badge variant={teacher.isVerified ? "success" : "outline"}>
                  {teacher.isVerified ? "Verified" : "Not verified"}
                </Badge>
              </>
            )}
            <Badge variant={teacher.onboardingCompleted ? "success" : "warning"}>
              {teacher.onboardingCompleted ? "Onboarding complete" : "Onboarding pending"}
            </Badge>
          </div>
          {showInsights && (
            <TabsList className={styles.tabs} aria-label="Teacher sections">
              {showAccountOverview && <TabsTrigger value="overview" className={styles.tab}>Overview</TabsTrigger>}
              <TabsTrigger value="insights" className={styles.tab}>
                <BarChart3 size={15} aria-hidden="true" />
                Insights
              </TabsTrigger>
              <TabsTrigger value="profile" className={styles.tab}>
                <UserRound size={15} aria-hidden="true" />
                Profile
              </TabsTrigger>
            </TabsList>
          )}
        </>
      )}
    </ConsoleDialogHeader>
  );

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <ConsoleDialogContent size={showInsights ? "xl" : "lg"} aria-describedby={undefined}>
        {showInsights && teacher ? (
          <Tabs value={tab} onValueChange={(value) => setTab(value as DialogTab)}>
            {header}
            <ConsoleDialogBody className={styles.body}>
              {showAccountOverview && <TabsContent value="overview"><AdminTeacherAccountOverview teacher={teacher} /></TabsContent>}
              <TabsContent value="insights">
                <AdminTeacherInsights teacher={teacher} />
              </TabsContent>
              <TabsContent value="profile">
                <ProfileDetails teacher={teacher} />
              </TabsContent>
            </ConsoleDialogBody>
          </Tabs>
        ) : (
          <>
            {header}
            {teacher && (
              <ConsoleDialogBody className={styles.body}>
                <ProfileDetails teacher={teacher} />
              </ConsoleDialogBody>
            )}
          </>
        )}
      </ConsoleDialogContent>
    </Dialog>
  );
}
