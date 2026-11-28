import { CamelCasePlugin } from "kysely";
import { kyselyIdentifierOverrides } from "./schema";

// Kysely's default CamelCasePlugin turns reminder1DaySentAt into
// reminder1_day_sent_at, but the column is reminder_1_day_sent_at: an
// underscore directly before a digit can't be recovered from the camelCase
// name. The schema helper lists every such table/column name in
// kyselyIdentifierOverrides (regenerated on every schema pull), so this
// subclass looks names up there first and falls back to the default mapping.
const reverseOverrides: Record<string, string> = Object.fromEntries(
  Object.entries(kyselyIdentifierOverrides).map(([camel, snake]) => [snake, camel])
);

export class FlootCamelCasePlugin extends CamelCasePlugin {
  protected override snakeCase(str: string): string {
    return Object.hasOwn(kyselyIdentifierOverrides, str) ? kyselyIdentifierOverrides[str] : super.snakeCase(str);
  }

  protected override camelCase(str: string): string {
    return Object.hasOwn(reverseOverrides, str) ? reverseOverrides[str] : super.camelCase(str);
  }
}
