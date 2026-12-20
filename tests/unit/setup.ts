import { randomUUID } from 'node:crypto'
import { tmpdir } from 'node:os'
import path from 'node:path'

// A file, not :memory:: libsql hands an in-memory connection to the first
// transaction and the next query opens a fresh, empty database.
const file = path.join(tmpdir(), `cocalendar-test-${randomUUID()}.db`)
process.env.TURSO_DATABASE_URL = `file:${file.replaceAll('\\', '/')}`
