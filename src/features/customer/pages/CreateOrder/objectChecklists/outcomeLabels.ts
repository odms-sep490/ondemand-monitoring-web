import type { Tr } from '../objects/draft'

export const outcomeLabels = (tr: Tr) => ({
  REQUIRED: tr('Bắt buộc', 'Required'),
  RECOMMENDED: tr('Đề xuất', 'Recommended'),
  OPTIONAL: tr('Tùy chọn', 'Optional'),
  CONSULT: tr('Cần tư vấn', 'Needs advice'),
})
