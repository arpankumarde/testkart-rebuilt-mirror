import { db } from "./db";

/**
 * Timing rules for live test papers. A paper only opens while its live test
 * runs, and answers stay hidden until submissions close, so an early submission
 * can't hand the answer key to students still sitting the paper.
 */

/** A submission in flight when the live test ends is still accepted for this long. */
export const LIVE_TEST_SUBMIT_GRACE_MS = 5 * 60 * 1000;

export type LiveTestPaper = {
  liveTestId: number;
  startTime: Date | null;
  endTime: Date;
};

export async function getLiveTestForTestItem(testItemId: number): Promise<LiveTestPaper | null> {
  const row = await db
    .selectFrom("mockTestItems")
    .innerJoin("liveTests", "liveTests.mockTestId", "mockTestItems.packageId")
    .select(["liveTests.id as liveTestId", "liveTests.startTime", "liveTests.endTime"])
    .where("mockTestItems.id", "=", testItemId)
    .executeTakeFirst();

  if (!row) return null;
  return {
    liveTestId: row.liveTestId,
    startTime: row.startTime ? new Date(row.startTime) : null,
    endTime: new Date(row.endTime),
  };
}

export async function isEnrolledInLiveTest(studentId: number, liveTestId: number): Promise<boolean> {
  const enrollment = await db
    .selectFrom("liveTestEnrollments")
    .select("id")
    .where("studentId", "=", studentId)
    .where("liveTestId", "=", liveTestId)
    .executeTakeFirst();
  return !!enrollment;
}

export function liveTestSubmissionsCloseAt(liveTest: { endTime: Date }): Date {
  return new Date(new Date(liveTest.endTime).getTime() + LIVE_TEST_SUBMIT_GRACE_MS);
}

/** True once no more submissions can arrive, so answers and final ranks can be shown. */
export function liveTestResultsReleased(liveTest: { endTime: Date }, now = new Date()): boolean {
  return now.getTime() > liveTestSubmissionsCloseAt(liveTest).getTime();
}

/**
 * Why the paper can't be used right now, or null when it can. Starting an
 * attempt needs the live window itself; loading questions and submitting also
 * allow the grace period after the end.
 */
export function liveTestWindowError(
  paper: LiveTestPaper,
  action: "start" | "continue",
  now = new Date()
): string | null {
  if (paper.startTime && now.getTime() < paper.startTime.getTime()) {
    return "This live test has not started yet.";
  }
  const closesAt = action === "start" ? paper.endTime : liveTestSubmissionsCloseAt(paper);
  if (now.getTime() > closesAt.getTime()) {
    return "This live test has ended.";
  }
  return null;
}

export function attemptStartedInLiveWindow(startedAt: Date | null, paper: LiveTestPaper): boolean {
  if (!startedAt) return false;
  const started = new Date(startedAt).getTime();
  if (paper.startTime && started < paper.startTime.getTime()) return false;
  return started <= paper.endTime.getTime();
}

/**
 * One paper's running time in seconds. A paper saved with subject-wise or
 * question-wise timing stores durationMinutes = 0 (teacher/live-tests/create),
 * so its real length is the sum of its subject or question durations; the live
 * player runs one overall countdown for that total.
 */
export async function effectiveItemDurationSeconds(item: {
  id: number;
  durationMinutes: number | null;
  subjectWiseTiming: boolean | null;
  questionWiseTiming: boolean | null;
}): Promise<number> {
  if (item.durationMinutes && item.durationMinutes > 0) {
    return Math.round(item.durationMinutes * 60);
  }
  if (!item.subjectWiseTiming && !item.questionWiseTiming) {
    return 0;
  }
  // Production papers mix these up (question-wise papers whose durations sit on
  // the subjects), so prefer the chosen mode's sum but fall back to the other.
  const [subjectRow, questionRow] = await Promise.all([
    db
      .selectFrom("testItemSubjects")
      .select((eb) => eb.fn.sum<number>("durationMinutes").as("total"))
      .where("testItemId", "=", item.id)
      .executeTakeFirst(),
    db
      .selectFrom("testQuestions")
      .select((eb) => eb.fn.sum<number>("durationSeconds").as("total"))
      .where("testId", "=", item.id)
      .executeTakeFirst(),
  ]);
  const subjectSeconds = Math.max(0, Math.round(Number(subjectRow?.total ?? 0) * 60));
  const questionSeconds = Math.max(0, Math.round(Number(questionRow?.total ?? 0)));
  if (item.questionWiseTiming && questionSeconds > 0) return questionSeconds;
  if (item.subjectWiseTiming && subjectSeconds > 0) return subjectSeconds;
  return Math.max(subjectSeconds, questionSeconds);
}

/** The paper's duration, summed over its package the same way live-tests/details reports it. */
export async function getLiveTestPaperDurationSeconds(testItemId: number): Promise<number> {
  const items = await db
    .selectFrom("mockTestItems as item")
    .innerJoin("mockTestItems as sibling", "sibling.packageId", "item.packageId")
    .select([
      "sibling.id as id",
      "sibling.durationMinutes",
      "sibling.subjectWiseTiming",
      "sibling.questionWiseTiming",
    ])
    .where("item.id", "=", testItemId)
    .execute();
  let total = 0;
  for (const item of items) {
    total += await effectiveItemDurationSeconds(item);
  }
  return Math.max(0, total);
}

/**
 * Seconds left on a live attempt. The clock never pauses: it runs from
 * startedAt for the paper's duration and stops at the live test's end.
 */
export function liveAttemptSecondsLeft(
  startedAt: Date,
  durationSeconds: number,
  paper: LiveTestPaper,
  now = new Date()
): number {
  const deadline = Math.min(new Date(startedAt).getTime() + durationSeconds * 1000, paper.endTime.getTime());
  return Math.max(0, Math.floor((deadline - now.getTime()) / 1000));
}
