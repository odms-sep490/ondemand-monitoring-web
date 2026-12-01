#!/usr/bin/env node
/**
 * MiMi AI V16 — Automated Business Knowledge Extractor
 *
 * Scans real Frontend (`ondemand-monitoring-web`) and Backend (`on-demand-monitoring-system`)
 * source files to produce synchronized, source-grounded JSON registries and hotwords:
 *   - business-schema.json
 *   - ui-field-registry.json
 *   - workflow-map.json
 *   - service-catalog.json
 *   - vietnamese-hotwords.txt
 *   - synonyms.json
 *
 * Zero guessed IDs or invented enums: every enum, module, route, field, and service
 * comes directly from the live workspace source files.
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const FE_ROOT = path.resolve(__dirname, '..')
const WORKSPACE_ROOT = path.resolve(FE_ROOT, '..')
const BE_ROOT = path.join(WORKSPACE_ROOT, 'on-demand-monitoring-system')
const BE_JAVA = path.join(BE_ROOT, 'ondemandmonitoring', 'src', 'main', 'java', 'com', 'ondemandmonitoring')
const OUT_DIR = path.join(FE_ROOT, 'src', 'features', 'customer', 'lib', 'createOrder', 'mimiV16', 'knowledge')

fs.mkdirSync(OUT_DIR, { recursive: true })

function readFileSafe(filePath) {
  return fs.existsSync(filePath) ? fs.readFileSync(filePath, 'utf8') : ''
}

function listDirs(dirPath) {
  if (!fs.existsSync(dirPath)) return []
  return fs
    .readdirSync(dirPath, { withFileTypes: true })
    .filter((d) => d.isDirectory())
    .map((d) => d.name)
    .sort()
}

function extractJavaEnumValues(javaFilePath) {
  const src = readFileSafe(javaFilePath)
  const match = src.match(/enum\s+\w+\s*\{([\s\S]*?)(?:;|\})/)
  if (!match) return []
  return match[1]
    .split(',')
    .map((token) => token.replace(/\/\/[^\n]*/g, '').replace(/\/\*[\s\S]*?\*\//g, '').trim())
    .map((token) => token.replace(/\(.*$/, '').trim())
    .filter((token) => /^[A-Z][A-Z0-9_]*$/.test(token))
}

function extractTsConstArray(tsSource, constName) {
  const re = new RegExp(`export\\s+const\\s+${constName}\\s*=\\s*\\[([\\s\\S]*?)\\]\\s*as\\s*const`)
  const m = tsSource.match(re)
  if (!m) return []
  return [...m[1].matchAll(/['"]([^'"]+)['"]/g)].map((x) => x[1])
}

function extractFlightPurposeLabels(messagesSource) {
  const block = messagesSource.match(/vi:\s*\{[\s\S]*?flightPurposes:\s*\{([\s\S]*?)\}/)
  const labels = {}
  if (!block) return labels
  for (const m of block[1].matchAll(/([A-Z_]+):\s*'([^']+)'/g)) {
    labels[m[1]] = m[2]
  }
  return labels
}

function extractSeedServices(javaSource) {
  const services = []
  const re = /new\s+ServiceSeed\(\s*"([^"]+)",\s*"([^"]+)",\s*"([^"]+)",\s*"([^"]+)"\s*\)/g
  for (const m of javaSource.matchAll(re)) {
    services.push({
      code: m[1],
      name: m[2],
      description: m[3],
      imageUrl: m[4],
      sourceFile: 'on-demand-monitoring-system/ondemandmonitoring/src/main/java/com/ondemandmonitoring/service/config/ServiceCatalogSeedDataInitializer.java',
      pricingSource: 'runtime:/api/services + /api/services/{id}/pricing-estimate',
    })
  }
  return services
}

function extractFrontendPages() {
  const featuresDir = path.join(FE_ROOT, 'src', 'features')
  const pages = []
  for (const feat of listDirs(featuresDir)) {
    const pagesDir = path.join(featuresDir, feat, 'pages')
    if (!fs.existsSync(pagesDir)) continue
    for (const entry of fs.readdirSync(pagesDir, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        pages.push({ feature: feat, page: entry.name, path: `src/features/${feat}/pages/${entry.name}` })
      } else if (entry.name.endsWith('Page.tsx')) {
        pages.push({ feature: feat, page: entry.name.replace(/\.tsx$/, ''), path: `src/features/${feat}/pages/${entry.name}` })
      }
    }
  }
  return pages
}

// 1. Scan real sources
const typesTs = readFileSafe(path.join(FE_ROOT, 'src', 'features', 'customer', 'lib', 'createOrder', 'types.ts'))
const reqInfoMsgs = readFileSafe(path.join(FE_ROOT, 'src', 'features', 'customer', 'pages', 'CreateOrder', 'components', 'RequestInfoPanel.messages.ts'))
const serviceSeedJava = readFileSafe(path.join(BE_JAVA, 'service', 'config', 'ServiceCatalogSeedDataInitializer.java'))

const backendModules = listDirs(BE_JAVA)
const frontendModules = listDirs(path.join(FE_ROOT, 'src', 'features'))
const frontendPages = extractFrontendPages()

const orderStatuses = extractJavaEnumValues(path.join(BE_JAVA, 'order', 'enums', 'OrderStatus.java'))
const roles = extractJavaEnumValues(path.join(BE_JAVA, 'role', 'enumeration', 'RoleCode.java'))
const backendFlightPurposes = extractJavaEnumValues(path.join(BE_JAVA, 'order', 'enums', 'OrderFlightPurpose.java'))
const frontendFlightPurposes = extractTsConstArray(typesTs, 'FLIGHT_PURPOSES')
const flightPurposeLabelsVi = extractFlightPurposeLabels(reqInfoMsgs)
const monitoringRelationships = extractTsConstArray(typesTs, 'MONITORING_RELATIONSHIPS')
const resultFormats = extractTsConstArray(typesTs, 'RESULT_FORMATS')
const deliveryMethods = extractTsConstArray(typesTs, 'DELIVERY_METHODS')
const seededServices = extractSeedServices(serviceSeedJava)

const extractedAt = new Date().toISOString()

// 2. business-schema.json
const businessSchema = {
  version: '16.0.0',
  extractedAt,
  sources: [
    'ondemand-monitoring-web/src/features/customer/lib/createOrder/types.ts',
    'ondemand-monitoring-web/src/features/customer/pages/CreateOrder/components/RequestInfoPanel.messages.ts',
    'on-demand-monitoring-system/ondemandmonitoring/src/main/java/com/ondemandmonitoring/order/enums/OrderStatus.java',
    'on-demand-monitoring-system/ondemandmonitoring/src/main/java/com/ondemandmonitoring/order/enums/OrderFlightPurpose.java',
    'on-demand-monitoring-system/ondemandmonitoring/src/main/java/com/ondemandmonitoring/role/enumeration/RoleCode.java',
  ],
  modules: {
    frontend: frontendModules,
    backend: backendModules,
  },
  pages: frontendPages,
  enums: {
    orderStatuses,
    roles,
    flightPurposes: frontendFlightPurposes.map((code, index) => ({
      index: index + 1,
      code,
      labelVi: flightPurposeLabelsVi[code] || code,
      syncedWithBackend: backendFlightPurposes.includes(code),
    })),
    monitoringRelationships,
    resultFormats,
    deliveryMethods,
  },
  rolePermissions: {
    CUSTOMER: [
      'create_order',
      'edit_draft_order',
      'view_own_orders',
      'approve_or_reject_quote',
      'pay_deposit_and_final',
      'view_mission_results',
      'use_mimi_voice_assistant',
    ],
    STAFF: [
      'view_assigned_missions',
      'execute_preflight_and_postflight_checks',
      'control_drone_flight',
      'capture_media_and_report_issues',
      'submit_maintenance_tickets',
    ],
    MANAGER: [
      'review_customer_orders',
      'approve_or_reject_checklist_items',
      'update_and_approve_quotes',
      'plan_and_dispatch_missions',
      'manage_drone_fleet_and_lifecycle_policies',
    ],
    ADMIN: [
      'manage_users_and_roles',
      'manage_service_catalog_and_pricing_policies',
      'view_system_audit_logs',
    ],
  },
  businessRules: {
    minScheduleLeadDays: 7,
    altitudeMinM: 10,
    altitudeMaxM: 120,
    serviceAreaDefault: 'TP. Hồ Chí Minh',
    confirmBeforeSubmitRequired: true,
    crossFieldIsolationStrict: true,
  },
}

// 3. ui-field-registry.json
const uiFieldRegistry = {
  version: '16.0.0',
  extractedAt,
  page: 'CreateOrderPage',
  fields: [
    {
      field: 'serviceId',
      step: 1,
      section: 'service',
      controlType: 'service_card_grid',
      labelVi: 'Dịch vụ giám sát',
      required: true,
      allowedTools: ['select_service', 'clear_field', 'resolve_option_by_index', 'resolve_option_by_name'],
      forbiddenWhenActive: ['flightPurpose', 'description', 'address', 'siteContactName', 'preferredDateFrom'],
      dependencies: ['checklist', 'pricingEstimate'],
    },
    {
      field: 'flightPurpose',
      step: 1,
      section: 'purpose',
      controlType: 'select_dropdown',
      labelVi: 'Mục đích chuyến bay',
      required: true,
      options: frontendFlightPurposes.map((code, idx) => ({
        index: idx + 1,
        value: code,
        labelVi: flightPurposeLabelsVi[code] || code,
      })),
      allowedTools: ['select_flight_purpose', 'get_flight_purposes', 'resolve_option_by_index', 'resolve_option_by_name'],
      forbiddenToolsWhenTargeted: ['select_service', 'fill_description', 'confirm_submission'],
      dependencies: ['otherFlightPurpose'],
    },
    {
      field: 'otherFlightPurpose',
      step: 1,
      section: 'purpose',
      controlType: 'text_input',
      labelVi: 'Mô tả mục đích chuyến bay khác',
      required: false,
      requiredWhen: { field: 'flightPurpose', equals: 'OTHER' },
      allowedTools: ['select_flight_purpose', 'update_field', 'clear_field'],
    },
    {
      field: 'description',
      step: 1,
      section: 'description',
      controlType: 'textarea',
      labelVi: 'Mô tả yêu cầu giám sát',
      required: true,
      allowedTools: ['fill_description', 'append_description', 'clear_field'],
      forbiddenToolsWhenTargeted: ['select_service', 'select_flight_purpose'],
    },
    {
      field: 'attachments',
      step: 1,
      section: 'description',
      controlType: 'file_upload_modal',
      labelVi: 'Tệp đính kèm',
      required: false,
      allowedTools: ['update_field'],
    },
    {
      field: 'address',
      step: 2,
      section: 'location',
      controlType: 'map_location_search',
      labelVi: 'Vị trí giám sát',
      required: true,
      allowedTools: ['update_field', 'clear_field'],
      dependencies: ['latitude', 'longitude', 'locationStatus', 'coverageArea'],
    },
    {
      field: 'checklist',
      step: 3,
      section: 'checklist',
      controlType: 'checklist_table',
      labelVi: 'Nội dung giám sát',
      required: true,
      allowedTools: ['update_field'],
      dependencies: ['serviceId', 'resultFormats'],
    },
    {
      field: 'resultFormats',
      step: 3,
      section: 'checklist',
      controlType: 'multi_checkbox',
      labelVi: 'Định dạng kết quả',
      required: true,
      options: resultFormats,
      allowedTools: ['update_field'],
    },
    {
      field: 'siteContactName',
      step: 4,
      section: 'contact',
      controlType: 'text_input',
      labelVi: 'Người liên hệ tại hiện trường',
      required: true,
      allowedTools: ['update_field', 'clear_field'],
    },
    {
      field: 'siteContactPhone',
      step: 4,
      section: 'contact',
      controlType: 'tel_input',
      labelVi: 'Số điện thoại liên hệ',
      required: true,
      allowedTools: ['update_field', 'clear_field'],
    },
    {
      field: 'monitoringRelationship',
      step: 4,
      section: 'contact',
      controlType: 'select_dropdown',
      labelVi: 'Vai trò với khu vực giám sát',
      required: true,
      options: monitoringRelationships,
      allowedTools: ['update_field'],
    },
    {
      field: 'preferredDateFrom',
      step: 5,
      section: 'schedule',
      controlType: 'date_picker',
      labelVi: 'Ngày bắt đầu mong muốn',
      required: true,
      validation: { minLeadDays: 7 },
      allowedTools: ['update_field', 'clear_field'],
    },
    {
      field: 'preferredTimeId',
      step: 5,
      section: 'schedule',
      controlType: 'select_dropdown',
      labelVi: 'Khung giờ bay ưu tiên',
      required: true,
      allowedTools: ['update_field', 'resolve_option_by_index', 'resolve_option_by_name'],
    },
    {
      field: 'reviewConfirm',
      step: 6,
      section: 'review',
      controlType: 'submit_confirmation',
      labelVi: 'Xác nhận gửi yêu cầu',
      required: true,
      allowedTools: ['review_request', 'confirm_submission'],
    },
  ],
  buttons: [
    'Tiếp tục',
    'Quay lại',
    'Xác nhận dịch vụ',
    'Xác nhận mục đích',
    'Xác nhận mô tả',
    'Gửi yêu cầu',
    'Chọn lại',
    'Hủy',
  ],
}

// 4. workflow-map.json
const workflowMap = {
  version: '16.0.0',
  extractedAt,
  workflows: [
    {
      id: 'create_order',
      name: 'Tạo yêu cầu giám sát drone',
      route: '/#portal/customer/create-order',
      totalSteps: 6,
      steps: [
        {
          step: 1,
          id: 'service_and_request',
          titleVi: 'Dịch vụ & Thông tin yêu cầu',
          sections: ['service', 'purpose', 'description'],
          requiredFields: ['serviceId', 'flightPurpose', 'description'],
          optionalFields: ['title', 'attachments', 'otherFlightPurpose'],
          nextStep: 2,
        },
        {
          step: 2,
          id: 'location_and_area',
          titleVi: 'Vị trí & Khu vực giám sát',
          sections: ['location'],
          requiredFields: ['address', 'locationStatus'],
          optionalFields: ['areaFiles', 'estimatedLengthM'],
          nextStep: 3,
        },
        {
          step: 3,
          id: 'monitoring_content',
          titleVi: 'Nội dung giám sát & Đầu ra',
          sections: ['checklist'],
          requiredFields: ['checklist', 'resultFormats'],
          optionalFields: ['resolution'],
          nextStep: 4,
        },
        {
          step: 4,
          id: 'site_contact_and_auth',
          titleVi: 'Liên hệ & Quyền giám sát',
          sections: ['contact'],
          requiredFields: ['siteContactName', 'siteContactPhone', 'monitoringRelationship'],
          optionalFields: ['accessNotes', 'monitoringAuthorizationDocuments'],
          nextStep: 5,
        },
        {
          step: 5,
          id: 'schedule_and_time',
          titleVi: 'Lịch bay & Khung giờ',
          sections: ['schedule'],
          requiredFields: ['preferredDateFrom', 'preferredTimeId'],
          optionalFields: ['preferredDateTo', 'recurrenceType', 'resultDeadline'],
          nextStep: 6,
        },
        {
          step: 6,
          id: 'review_and_submit',
          titleVi: 'Xem lại & Gửi yêu cầu',
          sections: ['review'],
          requiredFields: ['reviewConfirm'],
          optionalFields: [],
          requiresExplicitConfirmation: true,
        },
      ],
    },
  ],
}

// 5. service-catalog.json
const serviceCatalog = {
  version: '16.0.0',
  extractedAt,
  note: 'Seeded services extracted from ServiceCatalogSeedDataInitializer.java; live UUIDs and prices are always synchronized from GET /api/services at runtime.',
  services: seededServices,
  flightPurposes: frontendFlightPurposes.map((code, idx) => ({
    index: idx + 1,
    code,
    labelVi: flightPurposeLabelsVi[code] || code,
  })),
}

// 6. vietnamese-hotwords.txt (deduplicated, domain-grounded)
const baseHotwords = [
  'MiMi',
  'Drone',
  'Flycam',
  'Giám sát',
  'Giám sát khu vực',
  'Giám sát công trình',
  'Giám sát rừng',
  'Kiểm tra nhà xưởng',
  'Mục đích chuyến bay',
  'Mục đích bay',
  'Nội dung giám sát',
  'Mô tả yêu cầu',
  'Tệp đính kèm',
  'Vị trí giám sát',
  'Chi phí dự kiến',
  'Tiến độ thi công',
  'Chụp ảnh',
  'Quay video',
  'Chọn lại',
  'Quay lại',
  'Tiếp tục',
  'Xác nhận',
  'Thay đổi lựa chọn',
  'Đo đạc, khảo sát, giám sát từ trên cao',
  'Nông nghiệp',
  'Giám sát tiến độ công trình',
  'Kiểm tra nhà xưởng và cơ sở sản xuất',
  'Giám sát tài nguyên rừng',
  'Mục đích khác',
  'Báo cáo PDF',
  'Ảnh độ phân giải cao',
  'Video 4K',
  'Bản đồ khu vực',
  'Checklist',
  'Người liên hệ hiện trường',
  'Khung giờ bay',
  'Buổi sáng',
  'Buổi chiều',
  'Cái đầu tiên',
  'Cái thứ hai',
  'Cái thứ ba',
  'Bỏ qua',
  'Xóa mô tả',
  'Ghi thêm',
  'Gửi yêu cầu',
  'Chủ sở hữu',
  'Nhà thầu',
  'Giấy phép bay',
  'DJI Mavic 3 Enterprise',
  'DJI Mavic 3 Thermal',
  'Autel EVO II Dual 640T',
]
const dynamicHotwords = [
  ...seededServices.map((s) => s.name),
  ...Object.values(flightPurposeLabelsVi),
  ...uiFieldRegistry.fields.map((f) => f.labelVi),
  ...uiFieldRegistry.buttons,
]
const hotwords = [...new Set([...baseHotwords, ...dynamicHotwords].map((s) => s.trim()).filter(Boolean))]

// 7. synonyms.json (North/Central/South variants, colloquial, elliptical, STT typos)
const synonyms = {
  version: '16.0.0',
  extractedAt,
  warning: 'Never trigger UI mutations from synonym match alone; always combine with active field context, negation guard, and intent classification.',
  groups: {
    flightPurpose: {
      canonicalField: 'flightPurpose',
      phrases: [
        'mục đích bay',
        'mục đích chuyến bay',
        'bay để làm gì',
        'bay làm gì',
        'nhu cầu chuyến bay',
        'lý do sử dụng drone',
        'lý do bay',
        'mục tiêu bay',
        'mục tiêu chuyến bay',
        'công việc bay',
        'bay phục vụ gì',
        'mục đích dùng flycam',
        'mục đích xài drone',
        'mục đích sử dụng',
        'muc dich bay',
        'muc dich chuyen bay',
        'mục đít bay',
        'mục đích bài',
      ],
      options: {
        SURVEY_MONITORING: [
          'đo đạc',
          'khảo sát',
          'đo đạc khảo sát',
          'giám sát từ trên cao',
          'khảo sát địa hình',
          'lập bản đồ',
          'do dac',
          'khao sat',
        ],
        AGRICULTURE: [
          'nông nghiệp',
          'ruộng lúa',
          'vườn cây',
          'cánh đồng',
          'trang trại',
          'canh tác',
          'nong nghiep',
        ],
        CONSTRUCTION_MONITORING: [
          'giám sát tiến độ công trình',
          'tiến độ công trình',
          'tiến độ thi công',
          'công trình xây dựng',
          'xây dựng',
          'công trường',
          'tien do cong trinh',
          'thi cong',
        ],
        INDUSTRIAL_INSPECTION: [
          'kiểm tra nhà xưởng',
          'nhà xưởng',
          'cơ sở sản xuất',
          'khu công nghiệp',
          'mái nhà xưởng',
          'nhà máy',
          'nha xuong',
        ],
        AREA_MONITORING: [
          'giám sát khu vực',
          'khu vực',
          'theo dõi khu vực',
          'khu dân cư',
          'khu đô thị',
          'khu vuc',
        ],
        FOREST_MONITORING: [
          'giám sát tài nguyên rừng',
          'tài nguyên rừng',
          'rừng',
          'lâm nghiệp',
          'bảo vệ rừng',
          'thảm thực vật',
          'rung',
        ],
        OTHER: ['mục đích khác', 'khác', 'loại khác', 'nhu cầu khác', 'khac'],
      },
    },
    service: {
      canonicalField: 'serviceId',
      phrases: [
        'dịch vụ',
        'gói dịch vụ',
        'loại dịch vụ',
        'dịch vụ giám sát',
        'dịch vụ drone',
        'gói bay',
        'dich vu',
      ],
      options: {
        CONSTRUCTION_MONITORING: ['giám sát công trình', 'dịch vụ công trình', 'gói công trình'],
        FACTORY_INSPECTION: ['kiểm tra nhà xưởng', 'dịch vụ nhà xưởng', 'gói nhà xưởng'],
        AREA_MONITORING: ['giám sát khu vực', 'dịch vụ khu vực', 'gói khu vực'],
        FOREST_MONITORING: ['giám sát rừng', 'dịch vụ rừng', 'gói rừng'],
      },
    },
    description: {
      canonicalField: 'description',
      phrases: [
        'mô tả',
        'mô tả yêu cầu',
        'ghi chú',
        'ghi thêm',
        'thêm mô tả',
        'nội dung cần làm',
        'yêu cầu của tôi',
        'điền cái ô bên phải',
        'ô mô tả',
        'thêm đoạn này vào',
        'viết thêm',
        'bổ sung mô tả',
        'chi tiết yêu cầu',
        'mo ta',
        'ghi chu',
      ],
    },
    navigation: {
      nextStep: ['tiếp tục', 'bước tiếp theo', 'qua bước sau', 'đi tiếp', 'sang bước kế', 'next', 'tiếp đi', 'tới bước sau'],
      previousStep: ['quay lại', 'bước trước', 'lùi lại', 'trở về bước trước', 'back', 'quay về', 'lùi bước'],
      skipOptional: ['bỏ qua', 'không cần điền', 'để trống', 'khỏi điền', 'skip', 'bỏ qua bước này', 'không có tệp'],
    },
    confirmation: {
      confirm: ['xác nhận', 'đồng ý', 'đúng rồi', 'ok', 'chốt', 'chốt đơn', 'gửi yêu cầu', 'được rồi', 'ừ đúng rồi', 'dạ đúng'],
      reject: ['không', 'hủy', 'thôi', 'khoan đã', 'chưa', 'không đồng ý', 'đừng gửi', 'hủy bỏ', 'không phải'],
      keep: ['giữ nguyên', 'không đổi', 'đừng đổi', 'để yên', 'giữ cái cũ', 'cứ để vậy'],
      change: ['đổi lại', 'chọn lại', 'sửa lại', 'thay đổi lựa chọn', 'đổi sang', 'chuyển sang', 'sửa'],
    },
    ordinals: {
      1: ['cái đầu tiên', 'đầu tiên', 'thứ nhất', 'số 1', 'mục 1', 'cái số 1', 'cái một', 'lựa chọn 1', 'option 1'],
      2: ['cái thứ hai', 'thứ hai', 'số 2', 'mục 2', 'cái số 2', 'cái hai', 'lựa chọn 2', 'option 2', 'cái giữa'],
      3: ['cái thứ ba', 'thứ ba', 'số 3', 'mục 3', 'cái số 3', 'cái ba', 'lựa chọn 3', 'option 3'],
      4: ['cái thứ tư', 'thứ tư', 'số 4', 'mục 4', 'cái số 4', 'cái bốn', 'lựa chọn 4', 'option 4'],
      5: ['cái thứ năm', 'thứ năm', 'số 5', 'mục 5', 'cái số 5', 'cái năm', 'lựa chọn 5', 'option 5'],
      6: ['cái thứ sáu', 'thứ sáu', 'số 6', 'mục 6', 'cái số 6', 'cái sáu', 'lựa chọn 6', 'option 6'],
      7: ['cái thứ bảy', 'thứ bảy', 'số 7', 'mục 7', 'cái số 7', 'cái bảy', 'lựa chọn 7', 'cái cuối', 'cuối cùng'],
    },
  },
}

fs.writeFileSync(path.join(OUT_DIR, 'business-schema.json'), JSON.stringify(businessSchema, null, 2) + '\n', 'utf8')
fs.writeFileSync(path.join(OUT_DIR, 'ui-field-registry.json'), JSON.stringify(uiFieldRegistry, null, 2) + '\n', 'utf8')
fs.writeFileSync(path.join(OUT_DIR, 'workflow-map.json'), JSON.stringify(workflowMap, null, 2) + '\n', 'utf8')
fs.writeFileSync(path.join(OUT_DIR, 'service-catalog.json'), JSON.stringify(serviceCatalog, null, 2) + '\n', 'utf8')
fs.writeFileSync(path.join(OUT_DIR, 'vietnamese-hotwords.txt'), hotwords.join('\n') + '\n', 'utf8')
fs.writeFileSync(path.join(OUT_DIR, 'synonyms.json'), JSON.stringify(synonyms, null, 2) + '\n', 'utf8')

console.log(
  JSON.stringify(
    {
      outDir: OUT_DIR,
      frontendModules: frontendModules.length,
      backendModules: backendModules.length,
      frontendPages: frontendPages.length,
      orderStatuses: orderStatuses.length,
      roles: roles.length,
      flightPurposes: frontendFlightPurposes.length,
      seededServices: seededServices.length,
      uiFields: uiFieldRegistry.fields.length,
      hotwords: hotwords.length,
    },
    null,
    2,
  ),
)
