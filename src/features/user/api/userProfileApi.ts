import { apiRequest } from '../../../shared/api/httpClient'
import type { UserRole, AuthProvider } from '../../auth/types'

export type CurrentUserProfile = {
  id: string
  email: string
  fullName: string
  role: UserRole
  linkedProviders: AuthProvider[]
  avatarUrl?: string
  avatarUpdatedAt?: string
  phoneNumber?: string
  emailVerified?: boolean
  active?: boolean
  createdAt?: string
  lastLoginAt?: string
  customerProfile?: {
    phoneNumber?: string
    address?: string
    companyName?: string
    citizenIdentificationNumber?: string
    companyTaxCode?: string
  }
}

export type UserProfileUpdateRequest = {
  fullName?: string
  phoneNumber?: string
  address?: string
  companyName?: string
  citizenIdentificationNumber?: string
  companyTaxCode?: string
}

export function canSetLocalPassword(profile?: CurrentUserProfile): boolean {
  return Boolean(
    profile?.linkedProviders?.includes('GOOGLE') &&
    !profile.linkedProviders.includes('LOCAL'),
  )
}

export const userProfileApi = {
  replaceAvatar(file: Blob) {
    const body = new FormData()
    body.append('file', file, 'avatar.jpg')
    return apiRequest<void>('/api/users/me/avatar', { method: 'PUT', body })
  },
  deleteAvatar: () =>
    apiRequest<void>('/api/users/me/avatar', { method: 'DELETE' }),
  logoutAll: () =>
    apiRequest<{ providerConfirmed: boolean }>('/api/auth/logout-all', {
      method: 'POST',
    }),
  getCurrent: (signal?: AbortSignal) =>
    apiRequest<CurrentUserProfile>('/api/users/me', { signal }),
  update: (body: UserProfileUpdateRequest) =>
    apiRequest<CurrentUserProfile>('/api/users/me', { method: 'PATCH', body }),
}
