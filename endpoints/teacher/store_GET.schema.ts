import { z } from "zod";
import superjson from "superjson";

export const schema = z.object({});

export type InputType = z.infer<typeof schema>;

/**
 * pending: the store code has not been seen in the domain's DNS yet.
 * verified: ownership proven and the site opens there, but Cloudflare protection is not on.
 * connected: fully set up; the teachapp.in address redirects to it unless it is down.
 */
export type StoreDomainStatus = "pending" | "verified" | "connected";

export type TeacherStoreOverview = {
  /** The plan includes a website right now. */
  eligible: boolean;
  /** A free name to prefill, from the profile link. Empty when there is none or a store exists. */
  suggestedName: string;
  store: {
    handle: string;
    /** Where students land: the connected domain while it works, or the teachapp.in address. */
    host: string;
    subdomainEnabled: boolean;
    state: "live" | "off" | "plan_ended" | "suspended";
    /** Null when it can be renamed now. */
    nextRenameAt: Date | null;
  } | null;
  domain: {
    domain: string;
    /** The value both DNS records point at. */
    target: string;
    status: StoreDomainStatus;
    /** A connected domain that stopped working, so the teachapp.in address no longer redirects to it. */
    down: boolean;
    /** What the last check found wrong, ready to show. */
    problem: string | null;
    checkedAt: Date | null;
  } | null;
};

export type OutputType = TeacherStoreOverview;

export const getTeacherStore = async (init?: RequestInit): Promise<OutputType> => {
  const result = await fetch(`/_api/teacher/store`, {
    method: "GET",
    ...init,
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  if (!result.ok) {
    const errorObject = superjson.parse<{ error: string }>(await result.text());
    throw new Error(errorObject.error);
  }
  return superjson.parse<OutputType>(await result.text());
};
