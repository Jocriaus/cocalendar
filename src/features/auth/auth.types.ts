import type { Membership } from '#/server/groups/groupService'

export type { Membership } from '#/server/groups/groupService'
export type { GroupRole, PermissionCode } from '#/server/permissions/catalogue'

/** The signed-in person, as `GET /api/v1/user/me` returns them. */
export interface AuthUser {
  id: number
  name: string
  email: string
  timeZone: string
  /** Each group they are in, with their role and permission codes. */
  memberships: Membership[]
}

export interface TokenResponse {
  accessToken: string
  /** Seconds until the access token expires. */
  access_expires_in: number
}

/** Sign-in and register answer with the account, before its groups are read. */
export interface LoginResponse extends TokenResponse {
  user: Omit<AuthUser, 'memberships'>
}

export interface MessageResponse {
  message: string
}
