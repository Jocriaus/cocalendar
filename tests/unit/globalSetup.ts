import { readdir, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'

// Windows keeps a database file locked until its worker exits, so the files
// tests/unit/setup.ts names are removed here, after every worker is done.
export default function setup() {
  return async () => {
    const files = await readdir(tmpdir())
    await Promise.all(
      files
        .filter((file) => /^cocalendar-test-.*\.db/.test(file))
        .map((file) => rm(path.join(tmpdir(), file), { force: true })),
    )
  }
}
