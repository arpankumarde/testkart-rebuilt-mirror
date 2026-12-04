type DateLike = Date | string | null | undefined;

const toTime = (value: DateLike): number | null => (value ? new Date(value).getTime() : null);

/**
 * The registration deadline that still applies to a live test. Most students
 * join once a test has started, so a deadline set before the start no longer
 * shuts them out: it is ignored and registration runs until the test ends.
 * A deadline at or after the start is kept.
 */
export function liveTestRegistrationDeadline(liveTest: {
  startTime: DateLike;
  registrationDeadline: DateLike;
}): Date | null {
  const deadline = toTime(liveTest.registrationDeadline);
  if (deadline === null) return null;
  const start = toTime(liveTest.startTime);
  if (start !== null && deadline < start) return null;
  return new Date(deadline);
}

/** Why a teacher's registration deadline can't be saved, or null when it can. */
export function registrationDeadlineError(schedule: {
  startTime: DateLike;
  endTime: DateLike;
  registrationDeadline: DateLike;
}): string | null {
  const deadline = toTime(schedule.registrationDeadline);
  if (deadline === null) return null;
  const start = toTime(schedule.startTime);
  if (start !== null && deadline < start) {
    return "Registration can't close before the test starts. Turn the deadline off to keep registration open until the test ends.";
  }
  const end = toTime(schedule.endTime);
  if (end !== null && deadline > end) {
    return "Registration deadline must be before the end time.";
  }
  return null;
}