import { useEffect } from 'react'
import { Button, Form, InputNumber, Select, Switch } from 'antd'
import { DeleteOutlined } from '@ant-design/icons'
import {
  autoWarnObjectLimit,
  limits,
  recognition,
  protectedType,
  type Catalog,
  type Translate,
  type Limits,
} from './catalog'

export function RulesForm({
  catalog,
  t,
  relations,
}: {
  catalog: Catalog
  t: Translate
  relations: boolean
}) {
  const choices = catalog.types
    .filter((type) =>
      relations ? type.code !== 'WHOLE_AREA' : !protectedType(type.code),
    )
    .map((type) => ({ label: t(type.nameVi, type.nameEn), value: type.code }))
  const key = relations ? 'relations' : 'mappings'
  const form = Form.useFormInstance()
  const order = [
    t('Loại cha', 'Parent type'),
    t('Loại con', 'Child type'),
    t('Quy tắc', 'Decision'),
  ]
  const osm = [
    t('Nhận diện', 'Recognition'),
    t('Loại đối tượng', 'Object type'),
    t('Ưu tiên', 'Priority'),
  ]
  return (
    <>
      <p>
        {relations
          ? t(
              'Chỉ thêm ngoại lệ cần thiết. Quy tắc chặn trùng và toàn khu vực luôn được ưu tiên.',
              'Only add exceptions. Duplicate and entire-area restrictions always take precedence.',
            )
          : t(
              'Số nhỏ được xét trước. Mỗi quy tắc chỉ gán cho một loại.',
              'Lower numbers take precedence. Map each rule to one type only.',
            )}
      </p>
      <Form.List
        name={key}
        rules={[
          {
            validator: (_, values) => {
              const keys = (values ?? []).map((v: Record<string, string>) =>
                relations ? v.parentCode + ':' + v.childCode : v.ruleCode,
              )
              return new Set(keys).size === keys.length
                ? Promise.resolve()
                : Promise.reject(
                    new Error(t('Quy tắc bị trùng.', 'Duplicate rule.')),
                  )
            },
          },
        ]}
      >
        {(rows, { add, remove }, { errors }) => (
          <>
            {rows.map(({ key: rowKey, name }) => (
              <div className="mo-rule" key={rowKey}>
                {relations ? (
                  <>
                    {['parentCode', 'childCode'].map((c, i) => (
                      <Form.Item
                        key={c}
                        name={[name, c]}
                        label={order[i]}
                        rules={[{ required: true }]}
                      >
                        <Select
                          showSearch
                          optionFilterProp="label"
                          options={choices}
                        />
                      </Form.Item>
                    ))}
                    <Form.Item
                      name={[name, 'decision']}
                      label={order[2]}
                      rules={[{ required: true }]}
                    >
                      <Select
                        options={[
                          { value: 'ALLOW', label: t('Cho phép', 'Allow') },
                          { value: 'CONFIRM', label: t('Xác nhận', 'Confirm') },
                          { value: 'DENY', label: t('Chặn', 'Deny') },
                        ]}
                      />
                    </Form.Item>
                  </>
                ) : (
                  <>
                    <Form.Item
                      label={osm[0]}
                      name={[name, 'ruleCode']}
                      rules={[{ required: true }]}
                    >
                      <Select
                        options={Object.entries(recognition).map(
                          ([value, label]) => ({ value, label }),
                        )}
                      />
                    </Form.Item>
                    <Form.Item
                      label={osm[1]}
                      name={[name, 'typeCode']}
                      rules={[{ required: true }]}
                    >
                      <Select options={choices} />
                    </Form.Item>
                    <Form.Item
                      label={osm[2]}
                      name={[name, 'priority']}
                      rules={[{ required: true }]}
                    >
                      <InputNumber min={0} max={9999} precision={0} />
                    </Form.Item>
                    <Form.Item
                      name={[name, 'active']}
                      label={t('Bật', 'On')}
                      valuePropName="checked"
                    >
                      <Switch />
                    </Form.Item>
                  </>
                )}
                <Button
                  type="text"
                  danger
                  aria-label={t('Gỡ quy tắc', 'Remove rule')}
                  icon={<DeleteOutlined />}
                  onClick={() => remove(name)}
                />
              </div>
            ))}
            <Form.ErrorList errors={errors} />
            <Button
              type="dashed"
              block
              disabled={
                rows.length >=
                (relations ? 1000 : Object.keys(recognition).length)
              }
              onClick={() => {
                add(
                  relations
                    ? { decision: 'CONFIRM' }
                    : { priority: 100, active: true },
                )
                form.scrollToField([key, rows.length])
              }}
            >
              {t('Thêm quy tắc', 'Add rule')}
            </Button>
          </>
        )}
      </Form.List>
    </>
  )
}

export function LimitsForm({ t }: { t: Translate }) {
  const groups: [string, (keyof typeof limits)[]][] = [
    [
      t('Tỷ lệ trong khu vực', 'Area coverage'),
      ['partial', 'almost', 'coverage'],
    ],
    [
      t('Tỷ lệ chồng lấn (IoU)', 'Overlap (IoU)'),
      ['notice', 'confirm', 'duplicate'],
    ],
    [
      t('Đối tượng và trường', 'Objects and fields'),
      ['objectLimit', 'warnAt', 'manualMin', 'fieldsPerType'],
    ],
    [
      t('Ảnh tham khảo', 'Reference images'),
      ['photosPerObject', 'photosPerOrder', 'photoMb', 'totalMb'],
    ],
  ]
  const form = Form.useFormInstance<Limits>()
  const objectLimit = Form.useWatch('objectLimit', form)
  useEffect(() => {
    if (typeof objectLimit !== 'number' || !Number.isFinite(objectLimit)) return
    const nextWarn = autoWarnObjectLimit(objectLimit)
    if (form.getFieldValue('warnAt') !== nextWarn) {
      form.setFieldValue('warnAt', nextWarn)
    }
  }, [form, objectLimit])
  const dependencies: Partial<
    Record<keyof typeof limits, [keyof typeof limits, boolean]>
  > = {
    almost: ['partial', true],
    confirm: ['notice', true],
    duplicate: ['confirm', true],
    photosPerOrder: ['photosPerObject', false],
    totalMb: ['photoMb', false],
  }
  return (
    <>
      <Form.Item
        name="osmEnabled"
        valuePropName="checked"
        label={t('Gợi ý từ OpenStreetMap', 'OpenStreetMap suggestions')}
      >
        <Switch />
      </Form.Item>
      {groups.map(([title, keys]) => (
        <section key={title}>
          <h4>{title}</h4>
          {keys.includes('partial') && (
            <p>
              {t(
                'Gợi ý cho khách dựa trên tỷ lệ diện tích của từng đối tượng nằm trong vùng khoanh. Dưới ngưỡng hiển thị, đối tượng sẽ bị ẩn kể cả khi bao phủ toàn vùng. Ngưỡng gần đầy đủ phải cao hơn ngưỡng hiển thị.',
                'Suggestions use the share of each object inside the drawn area. Objects below the visibility threshold are hidden even if they cover the entire area. The nearly complete threshold must be higher.',
              )}
            </p>
          )}
          <div className="mo-grid">
            {keys.map((k) => {
              const [vi, en, min, max] = limits[k]
              const dep = dependencies[k]
              const isAutoWarn = k === 'warnAt'
              return (
                <Form.Item
                  key={k}
                  name={k}
                  label={t(vi, en)}
                  extra={
                    isAutoWarn
                      ? t(
                          'Tự động tính bằng 80% số đối tượng tối đa.',
                          'Calculated automatically as 80% of max objects.',
                        )
                      : undefined
                  }
                  dependencies={dep ? [dep[0]] : []}
                  rules={[
                    { required: true },
                    {
                      validator: (_, v) => {
                        if (
                          dep &&
                          v < form.getFieldValue(dep[0]) + (dep[1] ? 1 : 0)
                        )
                          return Promise.reject(
                            new Error(
                              t(
                                'Kiểm tra thứ tự ngưỡng hoặc giới hạn tổng.',
                                'Check threshold order or total limit.',
                              ),
                            ),
                          )
                        return Promise.resolve()
                      },
                    },
                  ]}
                >
                  <InputNumber
                    min={min}
                    max={max}
                    precision={0}
                    disabled={isAutoWarn}
                  />
                </Form.Item>
              )
            })}
          </div>
        </section>
      ))}
    </>
  )
}
