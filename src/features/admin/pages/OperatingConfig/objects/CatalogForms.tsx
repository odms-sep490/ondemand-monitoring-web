import { useState } from 'react'
import {
  Button,
  Checkbox,
  Form,
  Input,
  InputNumber,
  Select,
  Switch,
} from 'antd'
import {
  ArrowUpOutlined,
  ArrowDownOutlined,
  DeleteOutlined,
  PlusOutlined,
} from '@ant-design/icons'
import {
  kinds,
  type Catalog,
  type Field,
  type Translate,
  type ObjectType,
} from './catalog'

type Props = { catalog: Catalog; t: Translate; editing: boolean }
export function Identity({ t, editing }: { t: Translate; editing: boolean }) {
  return (
    <>
      <div className="mo-grid">
        <Form.Item
          label={t('Mã', 'Code')}
          name="code"
          rules={[
            {
              required: true,
              pattern: /^[A-Z][A-Z0-9_]{1,47}$/,
              message: t(
                'Dùng 2–48 chữ in hoa, số hoặc _, bắt đầu bằng chữ.',
                'Use 2–48 uppercase letters, digits or _, starting with a letter.',
              ),
            },
          ]}
        >
          <Input disabled={editing} maxLength={48} placeholder="SOLAR_PANEL" />
        </Form.Item>
        <Form.Item
          label={t('Đang áp dụng', 'Active')}
          name="active"
          valuePropName="checked"
        >
          <Switch />
        </Form.Item>
        {(['nameVi', 'nameEn'] as const).map((key, i) => (
          <Form.Item
            key={key}
            name={key}
            label={
              i
                ? t('Tên tiếng Anh', 'English name')
                : t('Tên tiếng Việt', 'Vietnamese name')
            }
            rules={[{ required: true, whitespace: true }]}
          >
            <Input maxLength={150} />
          </Form.Item>
        ))}
      </div>
    </>
  )
}

export function TypeForm({ catalog, t, editing }: Props) {
  const form = Form.useFormInstance<ObjectType>()
  const selected = Form.useWatch('fields', form) ?? []
  return (
    <>
      <Identity t={t} editing={editing} />
      <div className="mo-grid">
        <Form.Item
          label={t('Biểu tượng', 'Icon')}
          name="icon"
          rules={[{ required: true, whitespace: true }]}
        >
          <Input maxLength={32} />
        </Form.Item>
        <Form.Item
          label={t('Màu trên bản đồ', 'Map color')}
          name="color"
          rules={[{ required: true, pattern: /^#[a-fA-F0-9]{6}$/ }]}
        >
          <Input type="color" className="mo-color" />
        </Form.Item>
        <Form.Item
          name="displayOrder"
          label={t('Thứ tự hiển thị', 'Display order')}
          rules={[{ required: true }]}
        >
          <InputNumber min={0} max={9999} precision={0} />
        </Form.Item>
        <Form.Item
          name="allowManual"
          label={t('Cho phép tự vẽ', 'Allow manual drawing')}
          valuePropName="checked"
        >
          <Switch />
        </Form.Item>
        <Form.Item
          name="minAreaM2"
          label={t('Gợi ý OSM từ (m²)', 'OSM minimum (m²)')}
          rules={[{ required: true }]}
        >
          <InputNumber min={0.01} max={1000000} precision={2} />
        </Form.Item>
        <Form.Item
          name="warnAreaM2"
          label={t('Cảnh báo tự vẽ dưới (m²)', 'Warn for drawings below (m²)')}
          rules={[{ required: true }]}
        >
          <InputNumber min={0} max={1000000} precision={2} />
        </Form.Item>
        <Form.Item
          name="descriptionVi"
          label={t('Mô tả tiếng Việt', 'Vietnamese description')}
        >
          <Input.TextArea maxLength={1000} />
        </Form.Item>
        <Form.Item
          name="descriptionEn"
          label={t('Mô tả tiếng Anh', 'English description')}
        >
          <Input.TextArea maxLength={1000} />
        </Form.Item>
      </div>
      <h4>
        {t('Thông tin bổ sung', 'Additional fields')} · {selected.length}/
        {catalog.settings.fieldsPerType}
      </h4>
      <p>
        {t(
          'Trường bắt buộc trả lời vẫn cho phép chọn “Không rõ”.',
          'Required fields still allow “Unknown”.',
        )}
      </p>
      <Form.List name="fields">
        {(rows, { add, move, remove }) => (
          <>
            {rows.map(({ key, name }) => (
              <div className="mo-binding" key={key}>
                <Form.Item
                  name={[name, 'fieldCode']}
                  rules={[{ required: true }]}
                >
                  <Select
                    aria-label={t('Trường', 'Field') + ' ' + (name + 1)}
                    showSearch
                    optionFilterProp="label"
                    placeholder={t('Chọn trường', 'Choose field')}
                    options={catalog.fields
                      .filter(
                        (f) => f.active || selected[name]?.fieldCode === f.code,
                      )
                      .map((f) => ({
                        value: f.code,
                        label:
                          t(f.nameVi, f.nameEn) +
                          (f.active ? '' : t(' (đã tắt)', ' (inactive)')),
                        disabled: selected.some(
                          (b, i) => i !== name && b?.fieldCode === f.code,
                        ),
                      }))}
                  />
                </Form.Item>
                <Form.Item name={[name, 'required']} valuePropName="checked">
                  <Checkbox>{t('Bắt buộc', 'Required')}</Checkbox>
                </Form.Item>
                <div>
                  <Button
                    type="text"
                    aria-label={t('Lên', 'Move up')}
                    icon={<ArrowUpOutlined />}
                    disabled={!name}
                    onClick={() => move(name, name - 1)}
                  />
                  <Button
                    type="text"
                    aria-label={t('Xuống', 'Move down')}
                    icon={<ArrowDownOutlined />}
                    disabled={name === rows.length - 1}
                    onClick={() => move(name, name + 1)}
                  />
                  <Button
                    type="text"
                    danger
                    aria-label={t('Gỡ trường', 'Remove field')}
                    icon={<DeleteOutlined />}
                    onClick={() => remove(name)}
                  />
                </div>
              </div>
            ))}
            <Button
              block
              type="dashed"
              icon={<PlusOutlined />}
              disabled={
                rows.length >= catalog.settings.fieldsPerType ||
                !catalog.fields.some(
                  (f) =>
                    f.active && !selected.some((b) => b?.fieldCode === f.code),
                )
              }
              onClick={() => add({ required: false })}
            >
              {t('Thêm từ thư viện', 'Add from library')}
            </Button>
          </>
        )}
      </Form.List>
    </>
  )
}

export function FieldForm({ t, editing }: Props) {
  const form = Form.useFormInstance<Field>()
  const kind = Form.useWatch('kind', form)
  const numeric = kind === 'DECIMAL' || kind === 'INTEGER'
  return (
    <>
      <Identity t={t} editing={editing} />
      <div className="mo-grid">
        <Form.Item
          name="kind"
          label={t('Kiểu dữ liệu', 'Data type')}
          rules={[{ required: true }]}
        >
          <Select
            disabled={editing}
            options={Object.entries(kinds).map(([value, pair]) => ({
              value,
              label: t(pair[0], pair[1]),
            }))}
          />
        </Form.Item>
        {numeric && (
          <>
            <Form.Item name="unit" label={t('Đơn vị', 'Unit')}>
              <Input disabled={editing} maxLength={20} />
            </Form.Item>
            <Form.Item name="minimum" label={t('Tối thiểu', 'Minimum')}>
              <InputNumber precision={kind === 'INTEGER' ? 0 : 6} />
            </Form.Item>
            <Form.Item
              name="maximum"
              dependencies={['minimum']}
              label={t('Tối đa', 'Maximum')}
              rules={[
                {
                  validator: (_, v) =>
                    form.getFieldValue('minimum') != null &&
                    v != null &&
                    v < form.getFieldValue('minimum')
                      ? Promise.reject(
                          new Error(
                            t(
                              'Phải bằng hoặc lớn hơn tối thiểu',
                              'Must be at least the minimum',
                            ),
                          ),
                        )
                      : Promise.resolve(),
                },
              ]}
            >
              <InputNumber precision={kind === 'INTEGER' ? 0 : 6} />
            </Form.Item>
          </>
        )}
      </div>
      <div className="mo-grid">
        <Form.Item
          name="hintVi"
          label={t('Hướng dẫn tiếng Việt', 'Vietnamese hint')}
        >
          <Input.TextArea maxLength={500} />
        </Form.Item>
        <Form.Item
          name="hintEn"
          label={t('Hướng dẫn tiếng Anh', 'English hint')}
        >
          <Input.TextArea maxLength={500} />
        </Form.Item>
      </div>
      {(kind === 'SINGLE' || kind === 'MULTIPLE') && (
        <Form.List
          name="options"
          rules={[
            {
              validator: (_, v) =>
                !v?.length ||
                new Set(v.map((o: { code: string }) => o?.code)).size !==
                  v.length
                  ? Promise.reject(
                      new Error(
                        t(
                          'Cần ít nhất một lựa chọn và mã không trùng.',
                          'Provide at least one option with distinct codes.',
                        ),
                      ),
                    )
                  : Promise.resolve(),
            },
          ]}
        >
          {(rows, { add, remove }, { errors }) => (
            <>
              <h4>{t('Danh sách lựa chọn', 'Choices')}</h4>
              {rows.map(({ key, name }) => (
                <div key={key} className="mo-option">
                  <Form.Item
                    name={[name, 'code']}
                    rules={[
                      { required: true, pattern: /^[A-Z][A-Z0-9_]{1,47}$/ },
                    ]}
                  >
                    <Input maxLength={48} placeholder={t('Mã', 'Code')} />
                  </Form.Item>
                  <Form.Item
                    name={[name, 'nameVi']}
                    rules={[{ required: true, whitespace: true }]}
                  >
                    <Input maxLength={150} placeholder="Tiếng Việt" />
                  </Form.Item>
                  <Form.Item
                    name={[name, 'nameEn']}
                    rules={[{ required: true, whitespace: true }]}
                  >
                    <Input maxLength={150} placeholder="English" />
                  </Form.Item>
                  <Button
                    type="text"
                    danger
                    aria-label={t('Xóa lựa chọn', 'Remove choice')}
                    icon={<DeleteOutlined />}
                    onClick={() => remove(name)}
                  />
                </div>
              ))}
              <Form.ErrorList errors={errors} />
              <Button
                type="dashed"
                block
                disabled={rows.length >= 50}
                onClick={() => add({})}
              >
                {t('Thêm lựa chọn', 'Add option')}
              </Button>
            </>
          )}
        </Form.List>
      )}
    </>
  )
}

export function Preview({
  type,
  catalog,
  t,
}: {
  type: ObjectType
  catalog: Catalog
  t: Translate
}) {
  const [unknown, setUnknown] = useState<Record<string, boolean>>({})
  return (
    <Form layout="vertical">
      <Form.Item label={t('Tên đối tượng', 'Object name')} required>
        <Input />
      </Form.Item>
      <Form.Item label={t('Loại đối tượng', 'Object type')} required>
        <Input disabled value={t(type.nameVi, type.nameEn)} />
      </Form.Item>
      <Form.Item
        label={t('Mô tả', 'Description')}
        required={type.code === 'OTHER'}
      >
        <Input.TextArea />
      </Form.Item>
      {type.fields.map((binding) => {
        const f = catalog.fields.find(
          (x) => x.code === binding.fieldCode && x.active,
        )
        if (!f) return null
        const choices = f.options.map((o) => ({
          value: o.code,
          label: t(o.nameVi, o.nameEn),
        }))
        return (
          <Form.Item
            key={f.code}
            label={t(f.nameVi, f.nameEn)}
            required={binding.required}
            extra={t(f.hintVi, f.hintEn)}
          >
            <fieldset
              disabled={unknown[f.code]}
              style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}
              hidden={unknown[f.code]}
            >
              {f.kind === 'SINGLE' || f.kind === 'MULTIPLE' ? (
                <Select
                  mode={f.kind === 'MULTIPLE' ? 'multiple' : undefined}
                  options={choices}
                />
              ) : f.kind === 'BOOLEAN' ? (
                <Select
                  options={[
                    t('Có', 'Yes'),
                    t('Không', 'No'),
                    t('Không rõ', 'Unknown'),
                  ].map((value) => ({ value }))}
                />
              ) : f.kind === 'LONG_TEXT' ? (
                <Input.TextArea maxLength={1000} />
              ) : f.kind === 'INTEGER' || f.kind === 'DECIMAL' ? (
                <InputNumber
                  min={f.minimum ?? undefined}
                  max={f.maximum ?? undefined}
                  precision={f.kind === 'INTEGER' ? 0 : undefined}
                  suffix={f.unit}
                />
              ) : (
                <Input
                  type={f.kind === 'DATE' ? 'date' : 'text'}
                  maxLength={255}
                />
              )}
            </fieldset>
            {binding.required && f.kind !== 'BOOLEAN' && (
              <Checkbox
                onChange={(e) =>
                  setUnknown({ ...unknown, [f.code]: e.target.checked })
                }
              >
                {t('Không rõ', 'Unknown')}
              </Checkbox>
            )}
          </Form.Item>
        )
      })}
    </Form>
  )
}
