/** The signed-in person, as `GET /api/v1/user/me` returns them. */
export interface AuthUser {
  id: number
  name: string
  email: string
  timeZone: string
}

export interface TokenResponse {
  accessToken: string
  /** Seconds until the access token expires. */
  access_expires_in: number
}

export interface LoginResponse extends TokenResponse {
  user: AuthUser
}

export interface MessageResponse {
  message: string
}
