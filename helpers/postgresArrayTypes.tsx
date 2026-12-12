// Array handling for postgres.js without its own type lookup. The driver learns
// array types from a query it runs on every new connection, and a failure of
// that query is unhandled and ends the process. limitedPostgres runs the same
// query once per process instead, where a failure can be handled, and registers
// the result here. The parsing and serializing follow the driver's src/types.js
// so values stay the same.

export const ARRAY_TYPES_QUERY = `
  select b.oid, b.typarray
  from pg_catalog.pg_type a
  left join pg_catalog.pg_type b on b.oid = a.typelem
  where a.typcategory = 'A'
  group by b.oid, b.typarray
  order by b.oid`;

const BOX_ARRAY = 1020;

type Parse = (text: string) => unknown;
type Serialize = (value: any) => string;
export type ArrayTypeRow = { oid: number; typarray: number };
export type TypeHandlers = { parsers: Record<number, any>; serializers: Record<number, any> };

export function parsePostgresArray(text: string, parse: Parse | undefined, delimiter = ","): unknown[] {
  const s = { i: 0, last: 0, str: "", quoted: false, char: "", previous: "" };
  const value = (raw: string) => (parse ? parse(raw) : raw);

  const loop = (): unknown[] => {
    const items: unknown[] = [];
    for (; s.i < text.length; s.i++) {
      s.char = text[s.i];
      if (s.quoted) {
        if (s.char === "\\") {
          s.str += text[++s.i];
        } else if (s.char === '"') {
          items.push(value(s.str));
          s.str = "";
          s.quoted = text[s.i + 1] === '"';
          s.last = s.i + 2;
        } else {
          s.str += s.char;
        }
      } else if (s.char === '"') {
        s.quoted = true;
      } else if (s.char === "{") {
        s.last = ++s.i;
        items.push(loop());
      } else if (s.char === "}") {
        s.quoted = false;
        if (s.last < s.i) items.push(value(text.slice(s.last, s.i)));
        s.last = s.i + 1;
        break;
      } else if (s.char === delimiter && s.previous !== "}" && s.previous !== '"') {
        items.push(value(text.slice(s.last, s.i)));
        s.last = s.i + 1;
      }
      s.previous = s.char;
    }
    if (s.last < s.i) items.push(value(text.slice(s.last, s.i + 1)));
    return items;
  };
  return loop();
}

export function serializePostgresArray(value: any, serialize: Serialize | undefined, delimiter = ","): any {
  if (!Array.isArray(value)) return value;
  if (!value.length) return "{}";
  if (Array.isArray(value[0])) {
    return "{" + value.map((item) => serializePostgresArray(item, serialize, delimiter)).join(delimiter) + "}";
  }
  const items = value.map((item) => {
    if (item === undefined) throw new Error("Undefined values are not allowed in an array");
    if (item === null) return "null";
    const text = serialize ? serialize(item) : "" + item;
    return '"' + text.replace(/\\/g, "\\\\").replace(/"/g, '\\"') + '"';
  });
  return "{" + items.join(delimiter) + "}";
}

/** Adds the array types to a client's own handlers, as the driver does itself. */
export function registerArrayTypes(rows: ArrayTypeRow[], { parsers, serializers }: TypeHandlers) {
  for (const { oid, typarray } of rows) {
    if (parsers[typarray] && serializers[typarray]) continue;
    const parse: Parse | undefined = parsers[oid];
    const delimiter = typarray === BOX_ARRAY ? ";" : ",";
    // With `array` set, the driver passes the text without its opening brace.
    parsers[typarray] = Object.assign((text: string) => parsePostgresArray(text, parse, delimiter), { array: true });
    serializers[typarray] = (value: any) => serializePostgresArray(value, serializers[oid], delimiter);
  }
}
