import type { SendEmailParams } from "./sendEmail";

/**
 * A teacher's TeachApp website as the sender of a student email. Every student email about
 * something done on a store takes one of these: it sets the From name and address, where replies
 * go, the header and footer (helpers/emailBaseTemplate) and where the links lead. Without one,
 * the email is Testkart's. helpers/storeEmail loads it.
 */
export type StoreEmailBrand = {
  name: string;
  /** The address the store is open at: www.their-domain.com or handle.teachapp.in. */
  host: string;
  supportEmail: string;
  fromAddress: string;
};

/** The sendEmail fields that make an email come from the store; nothing for Testkart's own. */
export const storeSender = (
  store: StoreEmailBrand | null | undefined
): Pick<SendEmailParams, "fromName" | "fromAddress" | "replyTo"> =>
  store ? { fromName: store.name, fromAddress: store.fromAddress, replyTo: store.supportEmail } : {};

/* Testkart's student pages and the TeachApp pages that show the same thing (app/learn in that repo). $1 is the first group. */
const STORE_PAGES: [RegExp, string][] = [
  [/^\/student\/tests/, "/learn/tests"],
  [/^\/student\/courses/, "/learn/courses"],
  [/^\/student\/shop/, "/learn/notes"],
  [/^\/student\/live-courses\/([0-9a-f-]{36})/, "/learn/live-courses/$1"],
  [/^\/student\/live-courses/, "/learn/live-courses"],
  [/^\/student\/(live-teaching|mentorship)/, "/learn/classes"],
  [/^\/mentorship\/classroom\/booking\/([0-9a-f-]{36})/, "/learn/classroom/$1"],
  [/^\/mentorship\/classroom\/group\/([0-9a-f-]{36})/, "/learn/classroom/group/$1"],
  [/^\/(live-teaching\/book\/|(expert|mentorship)\/?$)/, "/one-on-one"],
  [/^\/live-courses\/([^/?#]+)/, "/live-courses/$1"],
  [/^\/(live-test|mock-test\/live)/, "/learn/live"],
  [/^\/student/, "/learn"],
];

const TESTKART_URL = /https:\/\/testkart\.in(\/[^\s"<]*)?/g;
/* Stores have no unsubscribe page of their own, so that link stays as it is. */
const KEPT_PATHS = /^\/(_api\/)?email\/unsubscribe\b/;

/** Points every testkart.in link in a URL or a text body at the same page of the store. */
export const withStoreLinks = (value: string, store: StoreEmailBrand | null | undefined): string =>
  store
    ? value.replace(TESTKART_URL, (whole, path: string | undefined) => {
        if (KEPT_PATHS.test(path ?? "")) return whole;
        const entry = STORE_PAGES.find(([pattern]) => pattern.test(path ?? ""));
        const page = entry ? (path!.match(entry[0])![0].replace(entry[0], entry[1])) : "";
        return `https://${store.host}${page}`;
      })
    : value;
