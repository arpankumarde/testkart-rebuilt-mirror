import { limitedPostgres } from "./limitedPostgres";
import { parsePostgresArray, registerArrayTypes, serializePostgresArray } from "./postgresArrayTypes";

const withCode = (code: string) => Object.assign(new Error(code), { code });
const never = () => new Promise<never>(() => {});

/** A stand-in postgres.js client: `check` answers the query run on a new connection. */
const fakePool = (checks: Array<() => Promise<unknown>>, limitMs = 60) => {
  const log = { created: 0, ended: 0, released: 0, queries: [] as string[], close: () => {} };
  const pool = limitedPostgres((onclose) => {
    const check = checks[Math.min(log.created, checks.length - 1)];
    log.created++;
    log.close = onclose;
    return {
      options: { parsers: {}, serializers: {} },
      unsafe: (query: string) => {
        log.queries.push(query.trim());
        return check();
      },
      reserve: async () => ({
        unsafe: async (query: string) => query,
        release: () => {
          log.released++;
        },
      }),
      end: async () => {
        log.ended++;
      },
    };
  }, limitMs);
  return { pool, log };
};
const codeOf = (work: Promise<unknown>) =>
  work.then(
    () => "ok",
    (error) => error.code,
  );

describe("limitedPostgres", () => {
  it("fails every waiting query when no connection arrives in time, then recovers", async () => {
    const { pool, log } = fakePool([never, async () => []]);
    expect(await Promise.all([1, 2, 3].map(() => codeOf(pool.reserve())))).toEqual(Array(3).fill("DATABASE_WAIT_LIMIT"));
    expect(log.ended).toBe(1);
    expect(await codeOf(pool.reserve())).toBe("ok");
    expect(log.created).toBe(2);
  });

  it("passes a server error on at once and retries a refused connection", async () => {
    const refused = fakePool([() => Promise.reject(withCode("08P01"))]);
    expect(await codeOf(refused.pool.reserve())).toBe("08P01");
    expect(refused.log.created).toBe(1);
    const retried = fakePool([() => Promise.reject(withCode("ECONNREFUSED")), async () => []], 2000);
    expect(await codeOf(retried.pool.reserve())).toBe("ok");
    expect(retried.log.created).toBe(2);
  });

  it("does not count time spent behind the app's own long query", async () => {
    const { pool, log } = fakePool([async () => []]);
    const first = await pool.reserve();
    const second = codeOf(pool.reserve());
    await new Promise((resolve) => setTimeout(resolve, 150));
    first.release();
    expect(await second).toBe("ok");
    expect(log.released).toBe(1);
  });

  it("refuses to go on with a connection that closed while in use", async () => {
    const { pool, log } = fakePool([async () => []]);
    const held = await pool.reserve();
    log.close();
    expect(() => held.unsafe("select 1")).toThrowError("The database connection was closed");
    held.release();
    expect(log.released).toBe(0);
    expect(await codeOf(pool.reserve())).toBe("ok");
    expect(log.created).toBe(2);
  });

  it("loads the array types once per process", async () => {
    const { pool, log } = fakePool([async () => []]);
    (await pool.reserve()).release();
    log.close();
    (await pool.reserve()).release();
    expect(log.queries.length).toBe(2);
    expect(log.queries[0]).toContain("typarray");
    expect(log.queries[1]).toBe("select 1");
  });
});

describe("postgresArrayTypes", () => {
  it("round-trips quotes, backslashes, braces and nested arrays", () => {
    const values = ["x", 'y,"z', "a\\b", "{q}", "", "हिंदी"];
    expect(parsePostgresArray(serializePostgresArray(values, undefined).slice(1), undefined)).toEqual(values);
    expect(parsePostgresArray("{1,2},{3,4}}", Number)).toEqual([[1, 2], [3, 4]]);
    expect(parsePostgresArray("}", undefined)).toEqual([]);
  });

  it("uses the element type's own handlers and keeps existing entries", () => {
    const existing = () => "kept";
    const handlers = { parsers: { 23: Number, 1009: existing } as any, serializers: { 1009: existing } as any };
    registerArrayTypes([{ oid: 23, typarray: 1007 }, { oid: 25, typarray: 1009 }], handlers);
    expect(handlers.parsers[1007]("1,2}")).toEqual([1, 2]);
    expect(handlers.parsers[1007].array).toBe(true);
    expect(handlers.serializers[1007]([1, null])).toBe('{"1",null}');
    expect(handlers.parsers[1009]).toBe(existing);
  });
});
