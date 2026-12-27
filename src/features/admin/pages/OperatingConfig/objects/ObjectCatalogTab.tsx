import { useState } from 'react'
import {
  Alert,
  Button,
  Empty,
  Form,
  Input,
  Modal,
  Popconfirm,
  Spin,
  Tag,
  message,
} from 'antd'
import {
  DeleteOutlined,
  EditOutlined,
  EyeOutlined,
  PlusOutlined,
  SearchOutlined,
} from '@ant-design/icons'
import { useLanguage } from '../../../../../shared/i18n'
import { ServiceConfigEntry } from '../../ServiceConfig/Entry'
import { useApiQuery } from '../../../../../shared/hooks/useApiQuery'
import { ApiError } from '../../../../../shared/api/httpClient'
import {
  autoWarnObjectLimit,
  catalogApi,
  kinds,
  protectedType,
  recognition,
  type Catalog,
  type Field,
  type ObjectType,
  type Translate,
  type Rules,
  type Limits,
} from './catalog'
import { TypeForm, FieldForm, Preview } from './CatalogForms'
import { RulesForm, LimitsForm } from './RulesForm'
import { OsmAdmin } from './OsmAdmin'
import './objects.css'

type Section =
  'map' | 'types' | 'fields' | 'mappings' | 'relations' | 'settings'
type Editor =
  | { section: 'types'; value?: ObjectType }
  | { section: 'fields'; value?: Field }
  | { section: 'preview'; value: ObjectType }
  | { section: 'mappings' | 'relations' | 'settings' }
export function ObjectCatalogTab() {
  const { lang } = useLanguage()
  const t: Translate = (vi, en) => (lang === 'vi' ? vi : en)
  const { data, loading, error, reload } = useApiQuery(catalogApi.list, [])
  if (loading) return <Spin />
  if (error || !data)
    return (
      <Alert
        showIcon
        type="error"
        message={t(
          'Không tải được cấu hình đối tượng.',
          'Could not load the catalog.',
        )}
        action={<Button onClick={reload}>{t('Thử lại', 'Retry')}</Button>}
      />
    )
  return <CatalogPanel initial={data} t={t} reload={reload} />
}

function CatalogPanel({
  initial,
  t,
  reload,
}: {
  initial: Catalog
  t: Translate
  reload: () => void
}) {
  const [catalog, setCatalog] = useState(initial)
  const [section, open] = useState<Section>('types')
  const [editor, setEditor] = useState<Editor>()
  const [search, setSearch] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [stale, setStale] = useState(false)
  const [toast, context] = message.useMessage()
  const titles = {
    types: t('Loại đối tượng', 'Object types'),
    fields: t('Thư viện trường', 'Field library'),
    mappings: t('Nhận diện OSM', 'OSM recognition'),
    relations: t('Quan hệ', 'Relations'),
    settings: t('Giới hạn', 'Limits'),
    map: t('Dữ liệu bản đồ', 'Map data'),
    preview: t('Xem trước', 'Preview'),
  }
  const reset = () => {
    setError('')
    setEditor(undefined)
  }
  async function submit(request: () => Promise<Catalog>) {
    if (busy || stale) return
    setBusy(true)
    setError('')
    try {
      setCatalog(await request())
      reset()
      void toast.success(t('Đã lưu cấu hình.', 'Configuration saved.'))
    } catch (e) {
      const conflict = e instanceof ApiError && e.status === 409
      setStale(conflict)
      setError(
        conflict
          ? t(
              'Cấu hình đã thay đổi ở phiên khác. Tải lại để xem bản mới nhất.',
              'Settings changed in another session. Reload the latest version.',
            )
          : t(
              e instanceof ApiError
                ? e.message
                : 'Không lưu được. Vui lòng thử lại.',
              'Could not save. Check values and existing references.',
            ),
      )
    } finally {
      setBusy(false)
    }
  }
  function save(values: ObjectType | Field | Rules | Limits) {
    if (!editor || editor.section === 'preview') return
    const { version } = catalog
    switch (editor.section) {
      case 'types':
        return submit(() =>
          catalogApi.save(version, 'types', values, editor.value?.code),
        )
      case 'fields': {
        const field = values as Field
        const numeric = field.kind === 'INTEGER' || field.kind === 'DECIMAL'
        return submit(() =>
          catalogApi.save(
            version,
            'fields',
            {
              ...field,
              unit: numeric ? (field.unit ?? '') : '',
              minimum: numeric ? (field.minimum ?? null) : null,
              maximum: numeric ? (field.maximum ?? null) : null,
              options: ['SINGLE', 'MULTIPLE'].includes(field.kind)
                ? field.options
                : [],
            },
            editor.value?.code,
          ),
        )
      }
      case 'settings': {
        const next = values as Limits
        return submit(() =>
          catalogApi.save(version, 'settings', {
            ...next,
            warnAt: autoWarnObjectLimit(Number(next.objectLimit)),
          }),
        )
      }
      default:
        return submit(() =>
          catalogApi.save(version, 'rules', {
            mappings: catalog.mappings,
            relations: catalog.relations,
            ...(values as Partial<Rules>),
          }),
        )
    }
  }
  const failure = error && (
    <Alert
      showIcon
      type="error"
      message={error}
      action={
        stale ? (
          <Button onClick={reload}>{t('Tải lại', 'Reload')}</Button>
        ) : undefined
      }
    />
  )
  const list = section === 'types' || section === 'fields'
  const query = search.trim().toLowerCase()
  const rows = (section === 'types' ? catalog.types : catalog.fields).filter(
    (x) =>
      [x.nameEn, x.nameVi, x.code].some((s) => s.toLowerCase().includes(query)),
  )
  const start = { code: '', nameVi: '', nameEn: '', active: true }
  const initialValues =
    editor?.section === 'types'
      ? (editor.value ?? {
          ...start,
          descriptionVi: '',
          descriptionEn: '',
          icon: '📍',
          color: '#2563eb',
          allowManual: true,
          displayOrder: Math.min(
            9999,
            Math.max(0, ...catalog.types.map((x) => x.displayOrder)) + 10,
          ),
          minAreaM2: 20,
          warnAreaM2: 1,
          fields: [],
        })
      : editor?.section === 'fields'
        ? (editor.value ?? {
            ...start,
            hintVi: '',
            hintEn: '',
            kind: 'TEXT',
            unit: '',
            options: [],
          })
        : editor?.section === 'settings'
          ? catalog.settings
          : { mappings: catalog.mappings, relations: catalog.relations }
  const props = {
    catalog,
    t,
    editing: Boolean(editor && 'value' in editor && editor.value),
  }
  const name = (code: string) => {
    const x = catalog.types.find((x) => x.code === code)
    return x ? t(x.nameVi, x.nameEn) : code
  }
  const title =
    editor && (editor.section === 'types' || editor.section === 'fields')
      ? (editor.value ? t('Chỉnh sửa', 'Edit') : t('Thêm mới', 'Create')) +
        ' · ' +
        titles[editor.section]
      : editor
        ? titles[editor.section]
        : ''
  return (
    <div className="mo-panel">
      {context}
      <div className="mo-head">
        <div>
          <h3>{t('Đối tượng giám sát', 'Monitoring objects')}</h3>
          <p>
            {t(
              'Quản lý danh mục và thông tin khách hàng có thể cung cấp.',
              'Manage the catalog and information customers can provide.',
            )}
          </p>
        </div>
        <Tag>
          {t('Phiên bản', 'Version')} {catalog.version}
        </Tag>
      </div>
      <div className="mo-nav">
        <ServiceConfigEntry />
        {(
          [
            'types',
            'fields',
            'mappings',
            'relations',
            'settings',
            'map',
          ] as const
        ).map((key) => (
          <Button
            key={key}
            type={section === key ? 'primary' : 'text'}
            aria-pressed={section === key}
            onClick={() => {
              open(key)
              setSearch('')
            }}
          >
            {titles[key]}
          </Button>
        ))}
      </div>
      {!editor && failure}
      <div className="mo-toolbar">
        {list ? (
          <Input
            allowClear
            prefix={<SearchOutlined />}
            placeholder={t('Tìm theo tên hoặc mã', 'Search by name or code')}
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        ) : (
          <strong>{titles[section]}</strong>
        )}
        {section !== 'map' && (
          <Button
            disabled={busy || stale}
            type="primary"
            icon={
              list ? <PlusOutlined aria-hidden /> : <EditOutlined aria-hidden />
            }
            onClick={() => setEditor({ section } as Editor)}
          >
            {section === 'types'
              ? t('Thêm loại', 'Add type')
              : section === 'fields'
                ? t('Thêm trường', 'Add field')
                : t('Chỉnh sửa', 'Edit')}
          </Button>
        )}
      </div>
      {section === 'map' && <OsmAdmin t={t} />}
      {list && (
        <div className="mo-list">
          {!rows.length && (
            <Empty description={t('Không có kết quả', 'No results')} />
          )}
          {rows.map((row) => {
            const isType = 'icon' in row
            const system = isType && protectedType(row.code)
            const count = isType
              ? row.fields.length
              : catalog.types.filter((type) =>
                  type.fields.some((f) => f.fieldCode === row.code),
                ).length
            const resource = isType ? 'types' : 'fields'
            return (
              <div key={row.code} className="mo-row">
                <div className="mo-name">
                  {isType && (
                    <span
                      className="mo-icon"
                      style={{
                        borderColor: row.color,
                        backgroundColor: row.color + '12',
                      }}
                    >
                      {row.icon}
                    </span>
                  )}
                  <div>
                    <strong>{t(row.nameVi, row.nameEn)}</strong>
                    <small>{row.code}</small>
                  </div>
                </div>
                <span>
                  {isType
                    ? count + t(' trường', ' fields')
                    : t(kinds[row.kind][0], kinds[row.kind][1]) +
                      ' · ' +
                      count +
                      t(' loại', ' types')}
                </span>
                <span>
                  {system ? (
                    <Tag>{t('Hệ thống', 'System')}</Tag>
                  ) : (
                    <Tag color={row.active ? 'green' : 'default'}>
                      {row.active
                        ? t('Đang áp dụng', 'Active')
                        : t('Đã tắt', 'Inactive')}
                    </Tag>
                  )}
                </span>
                <div className="mo-actions">
                  {isType && (
                    <Button
                      type="text"
                      aria-label={titles.preview + ' ' + name(row.code)}
                      icon={<EyeOutlined />}
                      onClick={() =>
                        setEditor({ section: 'preview', value: row })
                      }
                    />
                  )}
                  {!system && (
                    <>
                      <Button
                        type="text"
                        disabled={busy || stale}
                        aria-label={
                          t('Sửa ', 'Edit ') + t(row.nameVi, row.nameEn)
                        }
                        icon={<EditOutlined />}
                        onClick={() =>
                          setEditor(
                            isType
                              ? { section: 'types', value: row }
                              : { section: 'fields', value: row },
                          )
                        }
                      />
                      <Popconfirm
                        title={
                          t('Xóa ', 'Delete ') + t(row.nameVi, row.nameEn) + '?'
                        }
                        okText={t('Xóa', 'Delete')}
                        cancelText={t('Hủy', 'Cancel')}
                        onConfirm={() =>
                          submit(() =>
                            catalogApi.remove(
                              catalog.version,
                              resource,
                              row.code,
                            ),
                          )
                        }
                      >
                        <Button
                          type="text"
                          disabled={busy || stale}
                          danger
                          aria-label={
                            t('Xóa ', 'Delete ') + t(row.nameVi, row.nameEn)
                          }
                          icon={<DeleteOutlined />}
                        />
                      </Popconfirm>
                    </>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}
      {section === 'mappings' && (
        <>
          <p>
            {t(
              'Ưu tiên số nhỏ trước. Các quy tắc nhận diện do hệ thống cung cấp.',
              'Lower priorities run first. Rules are supplied by the system.',
            )}
          </p>
          {catalog.mappings.map((m) => (
            <div className="mo-line" key={m.ruleCode}>
              <code>{recognition[m.ruleCode]}</code>
              <span>{name(m.typeCode)}</span>
              <Tag>
                {m.active
                  ? t('Ưu tiên ', 'Priority ') + m.priority
                  : t('Đã tắt', 'Inactive')}
              </Tag>
            </div>
          ))}
        </>
      )}
      {section === 'relations' && (
        <>
          <p>
            {t(
              'Ngoại lệ theo chiều từ loại cha đến loại con. Các cặp còn lại dùng quy tắc mặc định.',
              'Exceptions apply from parent to child. Other pairs follow default rules.',
            )}
          </p>
          {!catalog.relations.length && (
            <Empty description={t('Chưa có ngoại lệ', 'No exceptions')} />
          )}
          {catalog.relations.map((r) => (
            <div className="mo-line" key={r.parentCode + ':' + r.childCode}>
              <span>
                {name(r.parentCode)} → {name(r.childCode)}
              </span>
              <Tag>
                {
                  {
                    ALLOW: t('Cho phép', 'Allow'),
                    CONFIRM: t('Xác nhận', 'Confirm'),
                    DENY: t('Chặn', 'Deny'),
                  }[r.decision]
                }
              </Tag>
            </div>
          ))}
        </>
      )}
      {section === 'settings' && (
        <Form
          key={catalog.version}
          name="objectLimitsReadOnly"
          layout="vertical"
          disabled
          initialValues={catalog.settings}
        >
          <LimitsForm t={t} />
        </Form>
      )}
      {editor && (
        <Modal
          open
          width={editor.section === 'mappings' ? 850 : 700}
          title={title}
          onCancel={() => {
            if (!busy) {
              setEditor(undefined)
              if (!stale) setError('')
            }
          }}
          maskClosable={false}
          footer={null}
          className="mo-modal"
        >
          {editor.section === 'preview' ? (
            <Preview type={editor.value} catalog={catalog} t={t} />
          ) : (
            <Form
              layout="vertical"
              initialValues={initialValues}
              disabled={busy}
              onFinish={save}
              scrollToFirstError
            >
              {editor.section === 'types' ? (
                <TypeForm {...props} />
              ) : editor.section === 'fields' ? (
                <FieldForm {...props} />
              ) : editor.section === 'settings' ? (
                <LimitsForm t={t} />
              ) : (
                <RulesForm
                  catalog={catalog}
                  t={t}
                  relations={editor.section === 'relations'}
                />
              )}
              {failure}
              <div className="mo-footer">
                <Button
                  disabled={busy}
                  onClick={() => {
                    setEditor(undefined)
                    if (!stale) setError('')
                  }}
                >
                  {t('Hủy', 'Cancel')}
                </Button>
                <Button
                  type="primary"
                  htmlType="submit"
                  disabled={stale}
                  loading={busy}
                >
                  {t('Lưu thay đổi', 'Save changes')}
                </Button>
              </div>
            </Form>
          )}
        </Modal>
      )}
    </div>
  )
}
