// Mock handlers in the BE DTO shape (ApiResponse envelope) for:
//   GET/POST        /api/services            [BE shape]
//   GET/PUT/DELETE  /api/services/:id        [BE shape]
import type {
  ServiceResponse,
} from '../../features/admin/api/catalogApi'
import { createCollection } from '../db'
import { created, fail, ok, registerMockRoutes } from '../mockServer'

const services = createCollection<ServiceResponse[]>([
  {
    id: 'svc-construction',
    name: 'Giám sát công trình',
    description:
      'Chụp ảnh và video hiện trạng công trình, hỗ trợ theo dõi và đối chiếu tiến độ thi công theo từng thời điểm.',
    defaultPrice: 0,
    priceSource: 'UNPRICED',
    isActive: true,
    createdAt: '2026-01-10T08:00:00Z',
    updatedAt: '2026-02-01T08:00:00Z',
  },
  {
    id: 'svc-factory',
    name: 'Kiểm tra nhà xưởng',
    description:
      'Quan sát mái, bề mặt và các khu vực khó tiếp cận của nhà xưởng bằng hình ảnh và video từ drone.',
    defaultPrice: 0,
    priceSource: 'UNPRICED',
    isActive: true,
    createdAt: '2026-01-11T08:00:00Z',
    updatedAt: '2026-02-01T08:00:00Z',
  },
  {
    id: 'svc-area',
    name: 'Giám sát khu vực',
    description:
      'Chụp ảnh và video tổng quan một khu vực theo vị trí và phạm vi giám sát do khách hàng yêu cầu.',
    defaultPrice: 0,
    priceSource: 'UNPRICED',
    isActive: true,
    createdAt: '2026-01-12T08:00:00Z',
    updatedAt: '2026-02-01T08:00:00Z',
  },
  {
    id: 'svc-forest',
    name: 'Giám sát rừng',
    description:
      'Chụp ảnh và video khu vực rừng, ghi nhận hiện trạng và hỗ trợ quan sát các khu vực có dấu hiệu bất thường.',
    defaultPrice: 0,
    priceSource: 'UNPRICED',
    isActive: true,
    createdAt: '2026-01-13T08:00:00Z',
    updatedAt: '2026-02-01T08:00:00Z',
  },
])

let seq = 100
const notFound = (what: string) => fail(404, 'NOT_FOUND', `${what} not found`)

type ServiceBody = {
  name?: string
  description?: string
  isActive?: boolean
}
function validateService(b: ServiceBody) {
  const errors: Record<string, string> = {}
  if (!b.name?.trim()) errors.name = 'Name is required'
  return Object.keys(errors).length
    ? fail(400, 'VALIDATION_ERROR', 'Validation failed', errors)
    : null
}


registerMockRoutes([
  {
    method: 'PUT',
    path: '/api/services/:id/image',
    handler: async ({ params, body }) => {
      const service = services.find((row) => row.id === params.id)
      if (!service) return notFound('Service')
      const file = body instanceof FormData ? body.get('file') : null
      if (
        !(file instanceof Blob) ||
        file.size === 0 ||
        file.size > 5 * 1024 * 1024 ||
        !['image/jpeg', 'image/png', 'image/webp'].includes(file.type)
      ) {
        return fail(400, 'INVALID_REQUEST', 'Invalid illustration image')
      }
      service.imageUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader()
        reader.onload = () => resolve(String(reader.result))
        reader.onerror = () => reject(reader.error)
        reader.readAsDataURL(file)
      })
      service.updatedAt = new Date().toISOString()
      return ok(service)
    },
  },
  {
    method: 'DELETE',
    path: '/api/services/:id/image',
    handler: ({ params }) => {
      const service = services.find((row) => row.id === params.id)
      if (!service) return notFound('Service')
      service.imageUrl = null
      service.updatedAt = new Date().toISOString()
      return ok(service)
    },
  },
  {
    method: 'GET',
    path: '/api/services',
    handler: ({ query }) =>
      ok(
        query.get('activeOnly') === 'true'
          ? services.filter((s) => s.isActive)
          : [...services],
      ),
  },
  {
    method: 'POST',
    path: '/api/services',
    handler: ({ body }) => {
      const b = (body ?? {}) as ServiceBody
      const invalid = validateService(b)
      if (invalid) return invalid
      const now = new Date().toISOString()
      const svc: ServiceResponse = {
        id: `svc-${++seq}`,
        name: b.name!.trim(),
        description: b.description ?? '',
        defaultPrice: 0,
        priceSource: 'UNPRICED',
        isActive: b.isActive ?? true,
        createdAt: now,
        updatedAt: now,
      }
      services.push(svc)
      return created(svc)
    },
  },
  {
    method: 'GET',
    path: '/api/services/:id',
    handler: ({ params }) => {
      const svc = services.find((s) => s.id === params.id)
      return svc ? ok(svc) : notFound('Service')
    },
  },
  {
    method: 'PUT',
    path: '/api/services/:id',
    handler: ({ params, body }) => {
      const svc = services.find((s) => s.id === params.id)
      if (!svc) return notFound('Service')
      const b = (body ?? {}) as ServiceBody
      const invalid = validateService(b)
      if (invalid) return invalid
      svc.name = b.name!.trim()
      svc.description = b.description ?? ''
      svc.isActive = b.isActive ?? svc.isActive
      svc.updatedAt = new Date().toISOString()
      return ok(svc)
    },
  },
  {
    method: 'DELETE',
    path: '/api/services/:id',
    handler: ({ params }) => {
      const i = services.findIndex((s) => s.id === params.id)
      if (i < 0) return notFound('Service')
      services.splice(i, 1)
      return ok(null)
    },
  },
])
