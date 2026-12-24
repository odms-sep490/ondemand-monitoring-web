import { defineMessages } from '../../../../shared/i18n'

/**
 * Replies of MiMi's item tools. They contain no prices: every amount shown comes from the live
 * quotation (POST /api/item-pricing/preview) or the admin-managed catalog passed in at runtime.
 */
export const mimiItemMessages = defineMessages({
  vi: {
    defaultItemName: 'Hạng mục',
    catalogNotReady:
      'Bảng giá hạng mục chưa tải xong nên MiMi chưa thêm hay sửa hạng mục được. Bạn thử lại sau ít giây nhé.',
    typeUnknown: (query: string, options: string) =>
      `MiMi chưa khớp "${query}" với loại quan sát nào. Các loại hiện có: ${options}.`,
    typeAmbiguous: (query: string, options: string) =>
      `"${query}" khớp với nhiều loại quan sát (${options}). Bạn nói rõ loại nào giúp MiMi nhé.`,
    typeNeeded: (options: string) =>
      `Bạn cho MiMi biết loại quan sát của hạng mục này nhé. Các loại hiện có: ${options}.`,
    heightInvalid: 'Chiều cao hạng mục phải là số mét lớn hơn 0.',
    heightTooHigh: (max: string) => `Chiều cao tối đa cho một hạng mục là ${max} m nên MiMi chưa ghi nhận.`,
    clipInvalid: 'Mỗi clip video cần có thời lượng từ 1 giây trở lên.',
    photoClamped: (min: string) => `số ảnh tối thiểu là ${min}`,
    photoClampedNotice: (min: string) => `Mỗi hạng mục cần tối thiểu ${min} ảnh nên MiMi đã đặt ${min} ảnh.`,
    itemAdded: (name: string, type: string | null) =>
      type ? `Đã thêm hạng mục "${name}" (${type}).` : `Đã thêm hạng mục "${name}".`,
    itemUpdated: (name: string, changes: string) => `Đã cập nhật hạng mục "${name}": ${changes}.`,
    itemRemoved: (name: string) => `Đã xóa hạng mục "${name}".`,
    nothingToUpdate: (name: string) => `Không có thay đổi nào cho hạng mục "${name}".`,
    actionInvalid: 'MiMi chưa hiểu rõ thay đổi cho hạng mục nên chưa sửa gì. Bạn nói lại giúp MiMi nhé.',
    noItems: 'Hiện chưa có hạng mục nào. Bạn nói "thêm hạng mục" kèm loại quan sát để MiMi tạo nhé.',
    itemNotFound: (ref: string) => `MiMi không tìm thấy hạng mục "${ref}" trong danh sách hiện tại.`,
    needItemRef: (names: string) =>
      `Bạn đang có nhiều hạng mục (${names}). Bạn nói rõ hạng mục nào (theo số thứ tự hoặc tên) nhé.`,
    changeLabels: {
      name: (value: string) => `tên "${value}"`,
      type: (value: string) => `loại ${value}`,
      height: (value: string) => `chiều cao ${value} m`,
      photos: (value: string) => `${value} ảnh`,
      clips: (value: string) => (value ? `clip video ${value}` : 'không quay clip'),
      description: () => 'mô tả giám sát',
    },
    stillNeeded: (list: string) => `Hạng mục này còn thiếu: ${list}.`,
    missing: {
      name: 'tên',
      nameTooLong: 'tên ngắn hơn (tối đa 200 ký tự)',
      type: 'loại quan sát',
      height: 'chiều cao',
      heightMax: 'chiều cao hợp lệ',
      geometry: 'vị trí trên bản đồ',
      pinOutside: 'ghim nằm trong khu vực',
      footprintInvalid: 'vùng khoanh hợp lệ',
      footprintOutside: 'vùng khoanh nằm trong khu vực',
      photoMin: 'số ảnh tối thiểu',
      photoMax: 'số ảnh tối đa 1.000',
      clip: 'thời lượng clip',
      clipMax: 'clip dài tối đa 3.600 giây',
      clipCount: 'tối đa 20 clip',
      clipDescriptionTooLong: 'mô tả clip tối đa 500 ký tự',
      clipDescription: 'mô tả nội dung cho từng clip',
      photoDescription: 'mô tả nội dung cho từng ảnh (nhập ở thẻ hạng mục)',
      photoDescriptionTooLong: 'mô tả ảnh tối đa 500 ký tự',
      description: 'mô tả giám sát',
      descriptionTooLong: 'mô tả ngắn hơn (tối đa 2.000 ký tự)',
    },
    mapInstruction:
      'Vị trí do bạn đặt trên bản đồ: bấm "Ghim điểm" hoặc "Khoanh item" rồi bấm lên bản đồ trong khu vực giám sát. MiMi không tự đặt ghim hay vùng khoanh.',
    quote: {
      noItems: 'Chưa có hạng mục nào nên chưa có báo giá. Bạn thêm hạng mục ở bước Khu vực & hạng mục nhé.',
      notReady:
        'Báo giá sẽ hiện khi khu vực đã được vẽ và có ít nhất một hạng mục đủ loại quan sát, chiều cao và số ảnh.',
      loading: 'Báo giá đang được tính lại, bạn đợi một chút rồi hỏi MiMi lần nữa nhé.',
      error: 'MiMi chưa lấy được báo giá lúc này. Bạn bấm thử lại ở khung báo giá nhé.',
      total: (amount: string) => `Tạm tính hiện tại: ${amount} (trước VAT).`,
      orderLines: (list: string) => `Chi phí theo đơn: ${list}.`,
      itemLines: (list: string) => `Theo hạng mục: ${list}.`,
      skipped: (count: number) => `${count} hạng mục chưa đủ thông tin nên chưa được tính vào báo giá.`,
      vatUnconfirmed: 'VAT chưa được xác nhận.',
      vatConfirmed: 'VAT đã được xác nhận.',
      difficulty:
        'Hệ số độ khó do quản lý đặt sau khi xem xét, nên báo giá cuối cùng có thể khác tạm tính; không có chi phí ẩn nào ngoài các dòng trong bảng giá.',
    },
  },
  en: {
    defaultItemName: 'Item',
    catalogNotReady:
      'The item price catalog has not loaded yet, so MiMi cannot add or edit items. Please try again in a few seconds.',
    typeUnknown: (query: string, options: string) =>
      `MiMi could not match "${query}" to an observation type. Available types: ${options}.`,
    typeAmbiguous: (query: string, options: string) =>
      `"${query}" matches several observation types (${options}). Please say which one you mean.`,
    typeNeeded: (options: string) =>
      `Please tell MiMi the observation type of this item. Available types: ${options}.`,
    heightInvalid: 'The item height must be a number of metres greater than 0.',
    heightTooHigh: (max: string) => `The maximum height for one item is ${max} m, so MiMi did not apply it.`,
    clipInvalid: 'Each video clip needs a duration of at least 1 second.',
    photoClamped: (min: string) => `the minimum number of photos is ${min}`,
    photoClampedNotice: (min: string) => `Each item needs at least ${min} photos, so MiMi set ${min} photos.`,
    itemAdded: (name: string, type: string | null) =>
      type ? `Added item "${name}" (${type}).` : `Added item "${name}".`,
    itemUpdated: (name: string, changes: string) => `Updated item "${name}": ${changes}.`,
    itemRemoved: (name: string) => `Removed item "${name}".`,
    nothingToUpdate: (name: string) => `Nothing to change for item "${name}".`,
    actionInvalid: 'MiMi did not understand the item change, so nothing was edited. Please say it again.',
    noItems: 'There are no items yet. Say "add an item" with an observation type and MiMi will create it.',
    itemNotFound: (ref: string) => `MiMi could not find item "${ref}" in the current list.`,
    needItemRef: (names: string) =>
      `You have several items (${names}). Please say which one (by number or name).`,
    changeLabels: {
      name: (value: string) => `name "${value}"`,
      type: (value: string) => `type ${value}`,
      height: (value: string) => `height ${value} m`,
      photos: (value: string) => `${value} photos`,
      clips: (value: string) => (value ? `video clips ${value}` : 'no video clips'),
      description: () => 'monitoring description',
    },
    stillNeeded: (list: string) => `This item still needs: ${list}.`,
    missing: {
      name: 'a name',
      nameTooLong: 'a shorter name (at most 200 characters)',
      type: 'an observation type',
      height: 'a height',
      heightMax: 'a valid height',
      geometry: 'a location on the map',
      pinOutside: 'a pin inside the area',
      footprintInvalid: 'a valid outline',
      footprintOutside: 'an outline inside the area',
      photoMin: 'the minimum photo count',
      photoMax: 'at most 1,000 photos',
      clip: 'clip durations',
      clipMax: 'clips of at most 3,600 seconds',
      clipCount: 'at most 20 clips',
      clipDescriptionTooLong: 'clip descriptions of at most 500 characters',
      clipDescription: 'a description for every clip',
      photoDescription: 'a description for every photo (on the item card)',
      photoDescriptionTooLong: 'photo descriptions of at most 500 characters',
      description: 'a monitoring description',
      descriptionTooLong: 'a shorter description (at most 2,000 characters)',
    },
    mapInstruction:
      'You place the location on the map: press "Pin a point" or "Outline item", then click the map inside the monitoring area. MiMi never places pins or outlines itself.',
    quote: {
      noItems: 'There are no items yet, so there is no quotation. Add items in the Area & items step.',
      notReady:
        'The quotation appears once the area is drawn and at least one item has an observation type, a height and its photos.',
      loading: 'The quotation is being recalculated. Please wait a moment and ask MiMi again.',
      error: 'MiMi could not load the quotation right now. Please press retry in the quotation panel.',
      total: (amount: string) => `Current estimate: ${amount} (before VAT).`,
      orderLines: (list: string) => `Order-level costs: ${list}.`,
      itemLines: (list: string) => `By item: ${list}.`,
      skipped: (count: number) => `${count} incomplete item(s) are not included in the quotation yet.`,
      vatUnconfirmed: 'VAT is not confirmed yet.',
      vatConfirmed: 'VAT is confirmed.',
      difficulty:
        'The difficulty coefficient is set by the Manager after review, so the final quotation may differ from this estimate; there are no hidden costs beyond the lines in the price table.',
    },
  },
})
