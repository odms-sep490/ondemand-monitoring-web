import { defineMessages } from '../../../../../../shared/i18n'

export const areaSuggestionSettingsMessages = defineMessages({
  vi: {
    title: 'Gợi ý đối tượng từ bản đồ',
    intro:
      'Sau khi khách khoanh vùng, bản đồ hiện sẵn các công trình, khu đất có tên (dữ liệu OpenStreetMap) để khách bấm chọn thành hạng mục. Chọn loại quan sát gợi ý cho từng loại đối tượng; khách vẫn đổi được.',
    enabled: 'Bật gợi ý đối tượng',
    category: 'Loại đối tượng',
    type: 'Loại quan sát gợi ý',
    none: '— Để khách tự chọn —',
    save: 'Lưu cấu hình gợi ý',
    saved: 'Đã lưu cấu hình gợi ý đối tượng.',
    saveError: 'Không lưu được cấu hình gợi ý.',
    loading: 'Đang tải cấu hình gợi ý…',
    loadError: 'Không tải được cấu hình gợi ý.',
    retry: 'Thử lại',
    categories: {
      BUILDING: 'Toà nhà',
      CONSTRUCTION: 'Công trình đang xây',
      STRUCTURE: 'Cột / tháp / bồn chứa',
      WATER: 'Mặt nước',
      PARKING: 'Bãi đỗ xe',
      FARMLAND: 'Đất nông nghiệp',
      RECREATION: 'Công viên / sân',
      LAND_PLOT: 'Khu đất',
    } as Record<string, string>,
  },
  en: {
    title: 'Object suggestions from the map',
    intro:
      'Once the customer draws the area, the map shows named buildings and plots (OpenStreetMap data) to click as items. Choose the suggested observation type per kind of object; the customer can still change it.',
    enabled: 'Suggest objects',
    category: 'Kind of object',
    type: 'Suggested observation type',
    none: '— Customer chooses —',
    save: 'Save suggestion settings',
    saved: 'Suggestion settings saved.',
    saveError: 'Could not save the suggestion settings.',
    loading: 'Loading suggestion settings…',
    loadError: 'Could not load the suggestion settings.',
    retry: 'Retry',
    categories: {
      BUILDING: 'Building',
      CONSTRUCTION: 'Construction site',
      STRUCTURE: 'Tower / mast / tank',
      WATER: 'Water body',
      PARKING: 'Parking',
      FARMLAND: 'Farmland',
      RECREATION: 'Park / pitch',
      LAND_PLOT: 'Land plot',
    } as Record<string, string>,
  },
})
