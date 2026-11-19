import React from "react";
import { Link } from "react-router-dom";
import { ChevronRight, Video } from "lucide-react";
import { useLiveTeachingStatusPeek } from "../helpers/useLiveTeaching";
import { firstOpenStep } from "../helpers/liveTeachingForms";
import type { TeacherContentKind } from "../helpers/teacherContentKinds";
import { teacherContentKind } from "../helpers/teacherContentKinds";
import { TeacherKindTile } from "./TeacherKindTile";
import styles from "./TeacherOverviewQuickActions.module.css";

type Tone = "blue" | "lavender" | "peach" | "butter" | "mint";

type Row = {
  key: string;
  href: string;
  title: string;
  icon: React.ReactNode;
  status?: { label: string; tone: Tone };
};

const CREATE_ROWS: { kind: TeacherContentKind; title: string }[] = [
  { kind: "live_test", title: "Schedule a live test" },
  { kind: "mock_test", title: "Create a test series" },
  { kind: "digital_product", title: "Upload notes or a PDF" },
];

const liveIcon = (
  <span className={styles.liveIcon} aria-hidden="true">
    <Video size={15} />
  </span>
);

/*
 * Fills the To do slot when nothing is waiting on the teacher: live teaching
 * in its current state first, then the quickest things to make. Owners who
 * have not applied for live teaching get the invitation; managers only see
 * the live row once the owner has applied.
 */
export const TeacherOverviewQuickActions: React.FC<{ isOwner: boolean }> = ({ isOwner }) => {
  const { data: live } = useLiveTeachingStatusPeek(true);

  let liveRow: Row | null = null;
  if (live) {
    switch (live.status) {
      case "approved":
        liveRow = {
          key: "live",
          href: "/teacher/mentorship/bookings",
          title: "Your 1:1 schedule",
          icon: liveIcon,
          status: { label: "live", tone: "mint" },
        };
        break;
      case "pending":
        liveRow = {
          key: "live",
          href: "/teacher/mentorship?step=review",
          title: "Live teaching application",
          icon: liveIcon,
          status: { label: "in review", tone: "lavender" },
        };
        break;
      case "rejected":
        liveRow = {
          key: "live",
          href: "/teacher/mentorship",
          title: "Live teaching application",
          icon: liveIcon,
          status: { label: "changes needed", tone: "peach" },
        };
        break;
      case "revoked":
        liveRow = {
          key: "live",
          href: "/teacher/mentorship",
          title: "Live teaching",
          icon: liveIcon,
          status: { label: "paused", tone: "butter" },
        };
        break;
      default:
        if (isOwner) {
          liveRow = {
            key: "live",
            href: `/teacher/mentorship?step=${firstOpenStep(live.checklist)}`,
            title: "Teach 1:1 classes live",
            icon: liveIcon,
            status: { label: "new", tone: "blue" },
          };
        }
    }
  }

  const rows: Row[] = [
    ...(liveRow ? [liveRow] : []),
    ...CREATE_ROWS.map(({ kind, title }) => ({
      key: kind,
      href: teacherContentKind(kind).createPath,
      title,
      icon: <TeacherKindTile kind={kind} size="sm" />,
    })),
  ];

  return (
    <section className={styles.card} aria-labelledby="teacher-quick-actions">
      <h2 id="teacher-quick-actions" className={styles.title}>
        All caught up
      </h2>
      <ul className={styles.list}>
        {rows.map((row) => (
          <li key={row.key}>
            <Link to={row.href} className={styles.row}>
              {row.icon}
              <span className={styles.rowTitle}>{row.title}</span>
              {row.status && (
                <span className={styles.status} data-tone={row.status.tone}>
                  {row.status.label}
                </span>
              )}
              <ChevronRight className={styles.chevron} aria-hidden="true" />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
};
