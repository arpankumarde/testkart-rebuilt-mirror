import type { Sql } from "postgres";
import { ARRAY_TYPES_QUERY, registerArrayTypes, type ArrayTypeRow, type TypeHandlers } from "./postgresArrayTypes";

// Hands the app's single database connection to one query or transaction at a
// time, and limits how long a request waits to get it.
//
// postgres.js has no such limit. When the server or the pooler does not answer,
// a request can wait until the platform stops it after 15 minutes, and an error
// on a new connection during the driver's type lookup ends the process. So the
// client must be created with fetch_types: false. Every new connection is first
// checked with a plain query, whose errors can be handled, and the first of
// those loads the array types the driver would have looked up.
//
// Only time spent getting the connection counts. A request that queues behind
// its own long query is not cut off.

export const CONNECTION_WAIT_LIMIT_MS = 15_000;

// Shorter than the client's idle_timeout, so a connection the driver is about
// to close is checked again rather than used.
const TRUST_IDLE_MS = 4_000;
// Taking a connection that was just checked is immediate.
const RESERVE_LIMIT_MS = 2_000;
const RETRY_PAUSE_MS = 300;
const RETRYABLE = new Set(["CONNECT_TIMEOUT", "CONNECTION_CLOSED", "ECONNREFUSED", "ECONNRESET", "RESERVE_TIMEOUT"]);

export class DatabaseConnectionError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    cause?: unknown,
  ) {
    super(message, { cause });
    this.name = "DatabaseConnectionError";
  }
}

type Reserved = { unsafe: (...args: any[]) => any; release: () => void };
type Client = {
  options: TypeHandlers;
  unsafe: (query: string) => PromiseLike<unknown>;
  reserve: () => Promise<Reserved>;
  end: (options?: { timeout?: number }) => Promise<void>;
};
type Entry = { client: Client; closed: boolean; lastUsed: number };
type Waiter = { resolve: (reserved: Reserved) => void; reject: (error: unknown) => void };

const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

function within<T>(work: Promise<T>, ms: number, timeoutError: () => Error): Promise<T> {
  let timer: ReturnType<typeof setTimeout>;
  const limit = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(timeoutError()), ms);
  });
  return Promise.race([work, limit]).finally(() => clearTimeout(timer));
}

/**
 * `createClient` must return a postgres.js client with max: 1 and
 * fetch_types: false, and call `onclose` when its connection closes.
 */
export function limitedPostgres(createClient: (onclose: () => void) => unknown, waitLimitMs = CONNECTION_WAIT_LIMIT_MS): Sql {
  let entry: Entry | undefined;
  let arrayTypes: ArrayTypeRow[] | undefined;
  let busy = false;
  const waiters: Waiter[] = [];

  const current = (): Entry => {
    if (entry && !entry.closed) return entry;
    if (entry) discard(entry);
    const created: Entry = { client: undefined as unknown as Client, closed: false, lastUsed: 0 };
    created.client = createClient(() => {
      created.closed = true;
    }) as Client;
    if (arrayTypes) registerArrayTypes(arrayTypes, created.client.options);
    entry = created;
    return created;
  };

  const discard = (old: Entry) => {
    if (entry === old) entry = undefined;
    old.client.end({ timeout: 0 }).catch(() => {});
  };

  const take = async (from: Entry): Promise<Reserved> => {
    if (!arrayTypes) {
      arrayTypes = Array.from((await from.client.unsafe(ARRAY_TYPES_QUERY)) as ArrayTypeRow[]);
      registerArrayTypes(arrayTypes, from.client.options);
    } else if (Date.now() - from.lastUsed > TRUST_IDLE_MS) {
      await from.client.unsafe("select 1");
    }
    return within(
      from.client.reserve(),
      RESERVE_LIMIT_MS,
      () => new DatabaseConnectionError("RESERVE_TIMEOUT", "The database connection closed before it could be used"),
    );
  };

  const open = async (): Promise<{ from: Entry; reserved: Reserved }> => {
    const deadline = Date.now() + waitLimitMs;
    let lastError: unknown;
    const expired = () =>
      new DatabaseConnectionError(
        "DATABASE_WAIT_LIMIT",
        `No database connection within ${waitLimitMs / 1000} seconds`,
        lastError,
      );
    while (true) {
      const from = current();
      try {
        return { from, reserved: await within(take(from), deadline - Date.now(), expired) };
      } catch (error: any) {
        discard(from);
        if (!RETRYABLE.has(error?.code)) throw error;
        lastError = error;
        if (deadline - Date.now() <= RETRY_PAUSE_MS) throw expired();
        await pause(RETRY_PAUSE_MS);
      }
    }
  };

  const lend = (from: Entry, reserved: Reserved): Reserved => {
    let released = false;
    return {
      // The driver would reconnect here, outside the transaction that was open.
      unsafe: (...args) => {
        if (from.closed) throw new DatabaseConnectionError("CONNECTION_CLOSED", "The database connection was closed");
        return reserved.unsafe(...args);
      },
      release: () => {
        if (released) return;
        released = true;
        if (from.closed) {
          discard(from);
        } else {
          from.lastUsed = Date.now();
          reserved.release();
        }
        busy = false;
        next();
      },
    };
  };

  const next = () => {
    if (busy || !waiters.length) return;
    busy = true;
    open().then(
      ({ from, reserved }) => waiters.shift()!.resolve(lend(from, reserved)),
      (error) => {
        busy = false;
        // They were all waiting for this same connection.
        for (const waiter of waiters.splice(0)) waiter.reject(error);
      },
    );
  };

  const reserve = () =>
    new Promise<Reserved>((resolve, reject) => {
      waiters.push({ resolve, reject });
      next();
    });
  const end = async () => {
    if (entry) await entry.client.end();
  };

  // Kysely's dialect only calls reserve() and end().
  return Object.assign(() => {
    throw new Error("Use db from helpers/db");
  }, { reserve, end }) as unknown as Sql;
}
