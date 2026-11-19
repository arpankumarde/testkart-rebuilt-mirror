import superjson from "superjson";
import { Example, Screens, httpError, pending } from "@floot/examples";
import type { OutputType as Preferences } from "../endpoints/account/communication-preferences_GET.schema";
import { CommunicationPreferencesSection } from "./CommunicationPreferencesSection";

const PREFERENCES = "account/communication-preferences_GET";
const SAVE = "account/communication-preferences_POST";

const student = (promotional: Preferences["promotional"], hasMobileNumber = true): Preferences => ({
  promotional,
  role: "student",
  hasMobileNumber,
});

const allOn = student({ email: true, sms: true, whatsapp: true });
const someOff = student({ email: true, sms: false, whatsapp: false });
const allOff = student({ email: false, sms: false, whatsapp: false });
const noNumber = student({ email: true, sms: true, whatsapp: true }, false);
const teacher: Preferences = { promotional: { email: true, sms: true, whatsapp: true }, role: "teacher", hasMobileNumber: true };

/*
 * A switch flipped in a screen answers from the fixture, so saving reads as
 * real. The harness hands a function fixture { url, method, body }, and the
 * body is the superjson envelope the endpoint's own client sends.
 */
type Channel = keyof Preferences["promotional"];

const save = (from: Preferences) => {
  const state: Preferences = { ...from, promotional: { ...from.promotional } };
  return async ({ body }: { body?: string }): Promise<Preferences> => {
    const sent = superjson.parse<{ channel: Channel; enabled: boolean }>(body ?? "{}");
    state.promotional = { ...state.promotional, [sent.channel]: sent.enabled };
    return { ...state, promotional: { ...state.promotional } };
  };
};

export default function Showcase() {
  return (
    <>
      <h1>CommunicationPreferencesSection</h1>
      <p>
        One card, shared by the student profile and the teacher settings page. The three promotional channels each have
        their own switch and save on their own. Service and transactional messages are listed as always on, because they
        are - they carry sign-in codes, receipts and account notices, and have no switch behind them.
      </p>
      <p>
        The card reads its whole state from one endpoint, including whether the account has a mobile number, so it needs
        no auth context of its own. It is commented out on both real pages for now, so these screens are the only place
        it can be seen.
      </p>

      <Screens title="Communication preferences">
        <Example title="Everything on" backend={{ [PREFERENCES]: allOn, [SAVE]: save(allOn) }}>
          <CommunicationPreferencesSection />
        </Example>
        <Example title="SMS and WhatsApp off" backend={{ [PREFERENCES]: someOff, [SAVE]: save(someOff) }}>
          <CommunicationPreferencesSection />
        </Example>
        <Example title="All promotional off" backend={{ [PREFERENCES]: allOff, [SAVE]: save(allOff) }}>
          <CommunicationPreferencesSection />
        </Example>
        <Example
          title="No mobile number on the account"
          description="SMS and WhatsApp say what is missing instead of their usual line."
          backend={{ [PREFERENCES]: noNumber, [SAVE]: save(noNumber) }}
        >
          <CommunicationPreferencesSection />
        </Example>
        <Example
          title="Teacher"
          description="Same card, with the teacher wording for service messages."
          backend={{ [PREFERENCES]: teacher, [SAVE]: save(teacher) }}
        >
          <CommunicationPreferencesSection />
        </Example>
        <Example title="Loading" backend={{ [PREFERENCES]: pending }}>
          <CommunicationPreferencesSection />
        </Example>
        <Example title="Load failed" backend={{ [PREFERENCES]: httpError(500) }}>
          <CommunicationPreferencesSection />
        </Example>
      </Screens>
    </>
  );
}
