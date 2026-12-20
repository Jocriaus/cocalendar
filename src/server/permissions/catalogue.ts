import { GROUP_ROLES } from '#/server/db/schema'

export type GroupRole = (typeof GROUP_ROLES)[number]

const everyone = ['owner', 'admin', 'member'] as const
const managers = ['owner', 'admin'] as const
const ownerOnly = ['owner'] as const

/** Every permission code a route can ask for, and the roles that hold it. */
export const PERMISSIONS = {
  'GROUP.view': everyone,
  'EVENTS.create': everyone,
  'EVENTS.cancel_own': everyone,
  'EVENTS.cancel_any': managers,
  'GROUP.invite': managers,
  'GROUP.remove_member': managers,
  'GROUP.update': managers,
  'GROUP.manage_roles': ownerOnly,
  'GROUP.delete': ownerOnly,
} as const satisfies Record<string, readonly GroupRole[]>

export type PermissionCode = keyof typeof PERMISSIONS

export const PERMISSION_CODES = Object.keys(PERMISSIONS) as PermissionCode[]

const rolePermissions = (role: GroupRole): ReadonlySet<PermissionCode> =>
  new Set(
    PERMISSION_CODES.filter((code) =>
      (PERMISSIONS[code] as readonly GroupRole[]).includes(role),
    ),
  )

export const ROLE_PERMISSIONS: Record<
  GroupRole,
  ReadonlySet<PermissionCode>
> = {
  owner: rolePermissions('owner'),
  admin: rolePermissions('admin'),
  member: rolePermissions('member'),
}

export const permissionsFor = (role: GroupRole): PermissionCode[] => [
  ...ROLE_PERMISSIONS[role],
]
