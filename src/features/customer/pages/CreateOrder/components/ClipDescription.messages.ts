import { defineMessages } from '../../../../../shared/i18n'

export const clipDescriptionMessages = defineMessages({
  vi: {
    label: (n: number) => `Mô tả clip ${n}`,
    entry: (n: number, seconds: number) => `Clip ${n} (${seconds} giây)`,
    placeholder: 'Mô tả nội dung cần quay, ví dụ: quay toàn cảnh mái từ hướng Bắc',
  },
  en: {
    label: (n: number) => `Description of clip ${n}`,
    entry: (n: number, seconds: number) => `Clip ${n} (${seconds} s)`,
    placeholder: 'Describe what to film, e.g. a wide shot of the roof from the north',
  },
})
