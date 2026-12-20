import { readFile, readdir } from 'node:fs/promises'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { PERMISSIONS, ROLE_PERMISSIONS } from '#/server/permissions/catalogue'
import { createGroup } from '#/server/groups/groupService'
import { createInvite, acceptInvite } from '#/server/groups/inviteService'
import { requirePermission } from '#/server/permissions/requirePermission'
import { HttpError } from '#/server/http'
import { makeUser, setupTestDb } from './helpers/testDb'

setupTestDb()

async function routeFiles(dir: string): Promise<string[]> {
  const entries = await readdir(dir, { withFileTypes: true })
  const nested = await Promise.all(
    entries.map((entry) => {
      const full = path.join(dir, entry.name)
      if (entry.isDirectory()) return routeFiles(full)
      return entry.name === 'route.ts' ? [full] : []
    }),
  )
  return nested.flat()
}

describe('permission catalogue', () => {
  it('knows every code a route asks for', async () => {
    const files = await routeFiles(path.join('src', 'app', 'api'))
    const used = new Set<string>()
    for (const file of files) {
      const text = await readFile(file, 'utf8')
      for (const match of text.matchAll(/'([A-Z]+\.[a-z_]+)'/g))
        used.add(match[1])
    }
    expect(used.size).toBeGreaterThan(0)
    for (const code of used) expect(Object.keys(PERMISSIONS)).toContain(code)
  })

  it('gives the roles the table in the plan', () => {
    expect([...ROLE_PERMISSIONS.member].sort()).toEqual([
      'EVENTS.cancel_own',
      'EVENTS.create',
      'GROUP.view',
    ])
    expect(ROLE_PERMISSIONS.admin.has('GROUP.invite')).toBe(true)
    expect(ROLE_PERMISSIONS.admin.has('GROUP.manage_roles')).toBe(false)
    expect(ROLE_PERMISSIONS.admin.has('GROUP.delete')).toBe(false)
    expect(ROLE_PERMISSIONS.owner.size).toBe(Object.keys(PERMISSIONS).length)
  })
})

describe('requirePermission', () => {
  it('answers 404 to a non-member, 403 to a member without the code, and passes a holder', async () => {
    const owner = await makeUser('Owner')
    const member = await makeUser('Member')
    const stranger = await makeUser('Stranger')
    const group = await createGroup(owner, 'Choir')
    const invite = await createInvite(group.id, owner)
    await acceptInvite(invite.url.split('/join/')[1], member)

    const notFound = await requirePermission(
      stranger,
      group.id,
      'GROUP.view',
    ).catch((error: unknown) => error)
    expect(notFound).toBeInstanceOf(HttpError)
    expect(notFound).toMatchObject({ status: 404, code: 'not_found' })

    const forbidden = await requirePermission(
      member,
      group.id,
      'GROUP.invite',
    ).catch((error: unknown) => error)
    expect(forbidden).toMatchObject({
      status: 403,
      code: 'permission_required',
      details: { permission: 'GROUP.invite' },
    })

    await expect(
      requirePermission(member, group.id, 'GROUP.view'),
    ).resolves.toEqual({ role: 'member' })
    await expect(
      requirePermission(owner, group.id, 'GROUP.delete'),
    ).resolves.toEqual({ role: 'owner' })
  })
})
