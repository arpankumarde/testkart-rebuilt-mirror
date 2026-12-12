import {type GeneratedAlways, Kysely} from 'kysely'
import {PostgresJSDialect} from 'kysely-postgres-js'
import {DB} from './schema'
import postgres from 'postgres'
import {FlootCamelCasePlugin} from './flootCamelCasePlugin'
import {limitedPostgres} from './limitedPostgres'

export const db = new Kysely<DB>({
// Not the plain CamelCasePlugin: that one maps reminder1DaySentAt to a
// column that doesn't exist (see helpers/flootCamelCasePlugin).
plugins: [new FlootCamelCasePlugin()],
dialect: new PostgresJSDialect({
// Fails a request that gets no connection within 15 seconds.
postgres: limitedPostgres((onclose) => postgres(process.env.DATABASE_URL, {
// PgBouncer on CN1, in transaction mode; DATABASE_URL itself points at
// Postgres on 5432. The next query or transaction may run on another server
// connection, so session-level SET, session advisory locks, LISTEN and
// prepared statements do not work here. Use SET LOCAL and
// pg_advisory_xact_lock inside a transaction.
port: 6432,
// The pooler refuses unencrypted logins.
ssl: 'require',
prepare: false,
// limitedPostgres loads the array types itself. Never use this setting
// without it: every query would hang.
fetch_types: false,
onclose,
// Down from the 30s default, so that a connect CN1 does not answer is
// retried within the 15 second limit. A healthy connect takes well under 1s.
connect_timeout: 5,
// Every warm serverless instance holds one open pooler connection for up to
// idle_timeout seconds. The pooler takes 6000 of them.
idle_timeout: 8,
// Safety net against a connection that never reports idle for some reason
// (a driver-level edge case, not an expected case) - forces a hard close
// and reconnect after 10 minutes so a stuck connection can't hold a slot
// indefinitely.
max_lifetime: 60 * 10,
max: 1,
})),
}),
})
