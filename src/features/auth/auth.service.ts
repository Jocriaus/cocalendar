import { api } from '#/lib/axios'
import type {
  ChangePasswordDto,
  DeleteAccountDto,
  ForgotPasswordDto,
  LoginDto,
  RegisterDto,
  ResetPasswordDto,
} from './auth.schema'
import type {
  AuthUser,
  LoginResponse,
  MessageResponse,
  TokenResponse,
} from './auth.types'

export const AuthService = {
  REGISTER: async (body: RegisterDto): Promise<LoginResponse> =>
    (await api.post<LoginResponse>('/v1/auth/register', body)).data,

  LOGIN: async (credentials: LoginDto): Promise<LoginResponse> =>
    (await api.post<LoginResponse>('/v1/auth/login', credentials)).data,

  REFRESH: async (): Promise<TokenResponse> =>
    (await api.post<TokenResponse>('/v1/auth/refresh', {})).data,

  ME: async (signal?: AbortSignal): Promise<AuthUser> =>
    (await api.get<AuthUser>('/v1/user/me', { signal })).data,

  CHANGE_PASSWORD: async (body: ChangePasswordDto): Promise<MessageResponse> =>
    (await api.post<MessageResponse>('/v1/auth/change-password', body)).data,

  FORGOT_PASSWORD: async (body: ForgotPasswordDto): Promise<MessageResponse> =>
    (await api.post<MessageResponse>('/v1/auth/forgot-password', body)).data,

  RESET_PASSWORD: async (body: ResetPasswordDto): Promise<MessageResponse> =>
    (await api.post<MessageResponse>('/v1/auth/reset-password', body)).data,

  LOGOUT: async (): Promise<MessageResponse> =>
    (await api.post<MessageResponse>('/v1/auth/logout', {})).data,

  /** Ends every session of the account, this one included. */
  LOGOUT_ALL: async (): Promise<MessageResponse> =>
    (await api.post<MessageResponse>('/v1/auth/logout-all', {})).data,

  DELETE_ACCOUNT: async (body: DeleteAccountDto): Promise<MessageResponse> =>
    (await api.post<MessageResponse>('/v1/auth/delete-account', body)).data,
}
