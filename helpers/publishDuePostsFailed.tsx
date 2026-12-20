import { armStorePostTimer } from "./storePostTimer";

/** Runs when publishDuePosts failed for good: posts still due are tried again in about a minute. */
export async function publishDuePostsFailed(): Promise<void> {
  await armStorePostTimer();
}
