import { classifyTrafficSource } from "./classifyTrafficSource";
import { getOrderClientInfo, type OrderClientInfo } from "./orderClientInfo";
import { readVisitorContext } from "./readVisitorContext";
import { TEACHAPP_HEADERS, verifiedTeachAppCall } from "./teachAppSignature";

/**
 * The device and traffic source behind a form response, event registration or contact message,
 * stored in the same client_* columns as an order plus the visit's source.
 *
 * A submission from a teacher's website comes from TeachApp's server, so its details are in the
 * signed call's context header: us, um, uc (utm source, medium, campaign), rh (referrer host), lp
 * (landing path) and r (one label, when that is all there is). They are read only after the endpoint
 * has verified the call. On testkart.in they come from the visitor cookies.
 *
 * All of it is self-reported, except the IP. Never use it for access decisions, and never send it to
 * teachers: it is for Testkart's own team.
 */

export type SubmissionSource = {
  trafficSource: string | null;
  utmSource: string | null;
  utmMedium: string | null;
  utmCampaign: string | null;
  referrerHost: string | null;
  landingPath: string | null;
};

export type SubmissionClientInfo = OrderClientInfo & SubmissionSource;

const NO_SOURCE: SubmissionSource = {
  trafficSource: null,
  utmSource: null,
  utmMedium: null,
  utmCampaign: null,
  referrerHost: null,
  landingPath: null,
};

const TAG_RE = /^[a-z0-9_.-]{1,60}$/;
const HOST_RE = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/;
const PATH_RE = /^\/[\x21-\x7e]*$/;
const MAX_HOST = 80;
const MAX_PATH = 120;

const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");

function tag(value: unknown): string | null {
  const cleaned = text(value).toLowerCase();
  return TAG_RE.test(cleaned) ? cleaned : null;
}

function host(value: unknown): string | null {
  const cleaned = text(value).toLowerCase().replace(/^www\./, "");
  return cleaned.length <= MAX_HOST && HOST_RE.test(cleaned) ? cleaned : null;
}

function path(value: unknown): string | null {
  const cleaned = text(value).split(/[?#]/)[0].slice(0, MAX_PATH);
  return PATH_RE.test(cleaned) ? cleaned : null;
}

function storeSource(request: Request): SubmissionSource {
  const raw = request.headers.get(TEACHAPP_HEADERS.clientContext);
  if (!raw) return NO_SOURCE;
  const context = JSON.parse(decodeURIComponent(raw)) as Record<string, unknown> | null;
  if (!context || typeof context !== "object") return NO_SOURCE;
  const landingPath = path(context.lp);
  let utmSource = tag(context.us);
  let referrerHost = host(context.rh);
  if (!utmSource && !referrerHost) {
    referrerHost = host(context.r);
    if (!referrerHost) utmSource = tag(context.r);
  }
  if (!utmSource && !referrerHost && !landingPath) return NO_SOURCE;
  return {
    trafficSource: classifyTrafficSource(utmSource, referrerHost),
    utmSource,
    utmMedium: tag(context.um),
    utmCampaign: tag(context.uc),
    referrerHost,
    landingPath,
  };
}

function siteSource(request: Request): SubmissionSource {
  const { firstTouch, lastTouch } = readVisitorContext(request);
  const touch = lastTouch ?? firstTouch;
  if (!touch) return NO_SOURCE;
  return {
    trafficSource: touch.source,
    utmSource: touch.utmSource,
    utmMedium: touch.utmMedium,
    utmCampaign: touch.utmCampaign,
    referrerHost: touch.referrerHost,
    landingPath: null,
  };
}

function readSource(request: Request): SubmissionSource {
  try {
    return verifiedTeachAppCall(request) ? storeSource(request) : siteSource(request);
  } catch {
    return NO_SOURCE;
  }
}

/** Spread into the insert, once the endpoint has verified a TeachApp call. */
export function getSubmissionClientInfo(request: Request): SubmissionClientInfo {
  return { ...getOrderClientInfo(request), ...readSource(request) };
}