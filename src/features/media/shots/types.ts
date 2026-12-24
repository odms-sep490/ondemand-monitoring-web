export type ShotStatus = 'PENDING' | 'CAPTURED' | 'APPROVED' | 'REJECTED'

export type Shot = {
  shotId: string
  itemId: string
  itemName: string
  kind: 'PHOTO' | 'CLIP' | string
  description: string
  seconds?: number | null
  status: ShotStatus
  mediaIds: string[]
}

export type ShotProgress = {
  total: number
  pending: number
  captured: number
  approved: number
  rejected: number
}

export type ShotList = { shots: Shot[]; progress: ShotProgress }
