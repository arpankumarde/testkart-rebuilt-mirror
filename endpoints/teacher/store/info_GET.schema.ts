import { z } from "zod";
import superjson from "superjson";
import type { StoreContact } from "../../../helpers/storePages";
import type { StoreTheme } from "../../../helpers/storeTheme";
import type { StoreTracking } from "../../../helpers/storeTracking";

export const schema = z.object({});

export type InputType = z.infer<typeof schema>;

export type StorePageInfo = {
  /** terms, privacy, refunds, or the address of a page the teacher named. */
  kind: string;
  title: string;
  /** Null when a fixed page was never saved, so it starts from the template. */
  content: string | null;
  published: boolean;
  updatedAt: Date | null;
};

export type StoreInfo = {
  storeName: string;
  /** Where the website opens, or null while it does not. */
  url: string | null;
  /** The plan includes a website and it is not suspended. */
  canChange: boolean;
  /** The design the website is drawn with. */
  theme: StoreTheme;
  /** False while the contact details are only suggestions from the teacher's profile. */
  contactSaved: boolean;
  contact: StoreContact;
  /** IDs of the analytics and ad services on the website, blank for those not connected. */
  tracking: StoreTracking;
  pages: StorePageInfo[];
};

export type OutputType = StoreInfo;

export const getTeacherStoreInfo = async (init?: RequestInit): Promise<OutputType> => {
  const result = await fetch(`/_api/teacher/store/info`, {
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
