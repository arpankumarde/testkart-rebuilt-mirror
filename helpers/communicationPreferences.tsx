/**
 * Communication preferences - the promotional messages a student or teacher can
 * switch off, and which `email_unsubscribes` lists each switch owns.
 *
 * Service and transactional messages (OTPs, order confirmations, payouts,
 * account status, content review results) are out of scope on purpose: they go
 * out on email and SMS to everyone and carry no switch. Only promotional is
 * controllable.
 *
 * Switching a channel off writes one `email_unsubscribes` row per list below;
 * switching it back on deletes them. The list names are the ones the senders
 * already check, so a switch takes effect without touching send code:
 *
 *   student_marketing   helpers/autopilotChannels - student autopilot email
 *   teacher_onboarding  helpers/teacherOnboarding - the eight-email sequence
 *   whatsapp_marketing  helpers/autopilotChannels, and a STOP reply in
 *                       endpoints/webhooks/waplify_POST writes it too
 *   teacher_marketing   reserved for teacher promotional email outside the
 *                       onboarding sequence; nothing sends it yet
 *   promo_sms           reserved for promotional SMS; helpers/sendSMS is
 *                       OTP-only today, so nothing sends it yet
 *
 * Any new promotional sender must check its channel's lists here before it
 * sends, or the switch becomes decorative. `list` is a plain varchar, so a new
 * name needs no migration.
 *
 * Safe on both sides - no server-only imports.
 */

export const PROMOTIONAL_CHANNELS = ["email", "sms", "whatsapp"] as const;
export type PromotionalChannel = (typeof PROMOTIONAL_CHANNELS)[number];

/** The two roles that own preferences. Admins use the admin panel, not this. */
export type PreferenceRole = "student" | "teacher";

const LISTS: Record<PreferenceRole, Record<PromotionalChannel, readonly string[]>> = {
  student: {
    email: ["student_marketing"],
    sms: ["promo_sms"],
    whatsapp: ["whatsapp_marketing"],
  },
  teacher: {
    email: ["teacher_marketing", "teacher_onboarding"],
    sms: ["promo_sms"],
    whatsapp: ["whatsapp_marketing"],
  },
};

export const promotionalLists = (role: PreferenceRole, channel: PromotionalChannel): readonly string[] =>
  LISTS[role][channel];

/** Every list the role's switches own, so one query reads the whole state. */
export const allPromotionalLists = (role: PreferenceRole): string[] =>
  PROMOTIONAL_CHANNELS.flatMap((channel) => [...LISTS[role][channel]]);

export const isPreferenceRole = (role: string): role is PreferenceRole =>
  role === "student" || role === "teacher";

/** true means the person still receives that channel's promotional messages. */
export type PromotionalPreferences = Record<PromotionalChannel, boolean>;

/**
 * A channel is on unless one of its lists holds an opt-out row. Any single row
 * switches it off, so an unsubscribe taken from an email footer shows here too.
 */
export const promotionalPreferencesFromOptOuts = (
  role: PreferenceRole,
  optedOutLists: Iterable<string>
): PromotionalPreferences => {
  const optedOut = new Set(optedOutLists);
  return Object.fromEntries(
    PROMOTIONAL_CHANNELS.map((channel) => [channel, !promotionalLists(role, channel).some((list) => optedOut.has(list))])
  ) as PromotionalPreferences;
};
