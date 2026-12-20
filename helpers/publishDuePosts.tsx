import { armStorePostTimer, publishDueStorePosts } from "./storePostTimer";

/** Background task: puts scheduled website posts live when their time comes, then waits for the next one. */
export async function publishDuePosts(): Promise<void> {
  await publishDueStorePosts();
  await armStorePostTimer();
}
