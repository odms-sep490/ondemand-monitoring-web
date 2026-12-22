import { ObjectPictogram } from './ObjectPictogram'
import { exampleFor, fieldHint } from './objectExamples'
import { QuestionCircleOutlined } from '@ant-design/icons'
import { Checkbox, Input, InputNumber, Select } from 'antd'
import type { Field, Item, Selection, Tr, Value } from './draft'

const illustrated = new Set([
  'TERRAIN',
  'ROOF',
  'DENSITY',
  'SURFACE',
  'SPACE',
  'FACILITY',
  'STAGE',
  'INDUSTRY',
  'PARKING_TYPE',
  'GREEN_TYPE',
  'FOREST_TYPE',
  'FARMING',
  'GROWTH',
  'WATER_TYPE',
  'FLOW',
  'LAND_TYPE',
  'INFRA_TYPE',
])

function Control({
  f,
  v,
  on,
  tr,
}: {
  f: Field
  v: Value | null
  on: (v: Value | null) => void
  tr: Tr
}) {
  const label = tr(f.nameVi, f.nameEn)
  const options = f.options.map((o) => ({
    label: tr(o.nameVi, o.nameEn),
    value: o.code,
  }))
  switch (f.kind) {
    case 'INTEGER':
    case 'DECIMAL':
      return (
        <InputNumber
          aria-label={label}
          style={{ width: '100%' }}
          value={typeof v === 'number' ? v : null}
          placeholder={
            tr('Ví dụ: ', 'Example: ') +
            (f.kind === 'INTEGER' ? '3' : f.code === 'LENGTH' ? '150' : '12')
          }
          precision={f.kind === 'INTEGER' ? 0 : undefined}
          min={f.minimum ?? undefined}
          max={f.maximum ?? undefined}
          onChange={on}
        />
      )
    case 'SINGLE':
    case 'MULTIPLE':
      return (
        <Select
          aria-label={label}
          placeholder={
            f.kind === 'MULTIPLE'
              ? tr('Chọn một hoặc nhiều', 'Select one or more')
              : tr('Chọn một mục', 'Select one')
          }
          allowClear
          mode={f.kind === 'MULTIPLE' ? 'multiple' : undefined}
          options={options}
          value={v ?? undefined}
          onChange={(x) => on(x ?? null)}
        />
      )
    case 'LONG_TEXT':
      return (
        <Input.TextArea
          aria-label={label}
          maxLength={1000}
          value={String(v ?? '')}
          onChange={(e) => on(e.target.value)}
        />
      )
    default:
      return (
        <Input
          aria-label={label}
          type={f.kind === 'DATE' ? 'date' : 'text'}
          maxLength={255}
          value={String(v ?? '')}
          onChange={(e) => on(e.target.value)}
        />
      )
  }
}
export function DynamicFields({
  catalog,
  item,
  patch,
  tr,
}: {
  catalog: Selection
  item: Item
  patch: (changes: Partial<Item>) => void
  tr: Tr
}) {
  const whole = item.typeCode === 'WHOLE_AREA'
  const type = catalog.types.find((t) => t.code === item.typeCode)
  const orphan = Object.keys(item.answers).filter(
    (code) => !type?.fields.some((b) => b.fieldCode === code),
  )
  return (
    <>
      <label>
        {whole
          ? tr('Tên khu vực', 'Area name')
          : tr('Tên đối tượng', 'Object name')}{' '}
        *
        <Input
          required
          maxLength={150}
          value={item.name}
          onChange={(e) => patch({ name: e.target.value })}
        />
      </label>
      <label>
        {tr('Mô tả', 'Description')}
        {item.typeCode === 'OTHER' ? ' *' : ''}
        <Input.TextArea
          placeholder={
            whole
              ? tr(
                  'Ví dụ: Ưu tiên khu nhà chính và sân phía trước',
                  'Example: Focus on the main building and front yard',
                )
              : item.typeCode === 'OTHER'
                ? tr(
                    'Bạn muốn giám sát gì và ở đâu?',
                    'What would you like monitored and where?',
                  )
                : exampleFor(item.typeCode, tr).description
          }
          required={item.typeCode === 'OTHER'}
          maxLength={1000}
          autoSize={{ minRows: 2, maxRows: 5 }}
          value={item.description}
          onChange={(e) => patch({ description: e.target.value })}
        />
      </label>
      {item.typeCode === 'OTHER' && (
        <div className="od-custom-example">
          <ObjectPictogram kind="solar" />
          <div>
            <strong>
              {tr(
                'Nêu vị trí, đặc điểm và phần bạn muốn kiểm tra.',
                'Give the location, features and what to inspect.',
              )}
            </strong>
            <p>{exampleFor(item.typeCode, tr).description}</p>
          </div>
        </div>
      )}
      {orphan.map((code) => (
        <div key={code}>
          {code} · {JSON.stringify(item.answers[code])}{' '}
          <button
            type="button"
            onClick={() => {
              const answers = { ...item.answers }
              delete answers[code]
              patch({ answers })
            }}
          >
            {tr('Bỏ trường đã ngừng sử dụng', 'Remove retired field')}
          </button>
        </div>
      ))}
      {!!type?.fields.length && !whole && (
        <div className="od-field-heading">
          <h4>{tr('Đặc điểm đối tượng', 'Object characteristics')}</h4>
          <p>
            {tr(
              'Bạn có thể bỏ qua mục không bắt buộc hoặc chọn “Không rõ”.',
              'Skip optional fields or choose “Not sure”.',
            )}
          </p>
        </div>
      )}
      <div className={whole ? 'od-area-fields' : 'od-object-fields'}>
        {type?.fields.map((b) => {
          const f = catalog.fields.find((f) => f.code === b.fieldCode)
          if (!f) return null
          const a = item.answers[f.code]
          function change(value: Value | null, unknown = false) {
            const answers = { ...item.answers }
            if (
              !unknown &&
              (value == null ||
                (typeof value === 'string' && !value.trim()) ||
                (Array.isArray(value) && !value.length))
            )
              delete answers[b.fieldCode]
            else answers[b.fieldCode] = { unknown, value }
            patch({ answers })
          }
          const multiple = f.kind === 'MULTIPLE' && f.code === 'VEHICLE'
          const values = Array.isArray(a?.value) ? a.value : []
          const hint = tr(f.hintVi, f.hintEn) || fieldHint(f.code, tr)
          if (
            (multiple || (illustrated.has(f.code) && f.kind === 'SINGLE')) &&
            f.options.length > 0 &&
            f.options.length <= 8
          ) {
            return (
              <fieldset
                key={f.code}
                className="od-terrain"
                data-field={f.code}
                data-compact={f.options.length > 5}
              >
                <legend>
                  {tr(f.nameVi, f.nameEn)}
                  {b.required ? (
                    ' *'
                  ) : (
                    <small>{tr(' (không bắt buộc)', ' (optional)')}</small>
                  )}
                </legend>
                {hint && <p>{hint}</p>}
                <div>
                  {f.options.map((o) => {
                    const kind = o.nameEn.trim().toLowerCase()

                    const chosen =
                      !a?.unknown &&
                      (multiple ? values.includes(o.code) : a?.value === o.code)
                    return (
                      <button
                        type="button"
                        key={o.code}
                        aria-pressed={chosen}
                        onClick={() => {
                          if (!multiple) return change(chosen ? null : o.code)
                          change(
                            chosen
                              ? values.filter((v) => v !== o.code)
                              : [...values, o.code],
                          )
                        }}
                      >
                        <OptionIllustration field={f.code} kind={kind} />
                        <strong>{tr(o.nameVi, o.nameEn)}</strong>
                        {f.code !== 'TERRAIN' ? null : kind === 'flat' ? (
                          <span>
                            {tr('Sân trường, sân bóng', 'Schoolyards, fields')}
                          </span>
                        ) : kind === 'hilly' ? (
                          <span>
                            {tr(
                              'Sườn đồi, đường dốc',
                              'Hillsides, steep roads',
                            )}
                          </span>
                        ) : kind === 'other' ? (
                          <span>
                            {tr('Nhiều dạng địa hình', 'Mixed terrain')}
                          </span>
                        ) : null}
                      </button>
                    )
                  })}
                  <button
                    type="button"
                    aria-pressed={!!a?.unknown}
                    onClick={() => change(null, !a?.unknown)}
                  >
                    <QuestionCircleOutlined aria-hidden="true" />
                    <strong>{tr('Không rõ', 'Not sure')}</strong>
                    <span>{tr('Cần tư vấn', 'Need advice')}</span>
                  </button>
                </div>
              </fieldset>
            )
          }
          if (f.kind === 'BOOLEAN')
            return (
              <div key={f.code} className="od-field">
                <strong>
                  {tr(f.nameVi, f.nameEn)}
                  {b.required ? ' *' : ''}
                </strong>
                <div
                  role="group"
                  aria-label={tr(f.nameVi, f.nameEn)}
                  className="od-bool"
                >
                  {([true, false, null] as const).map((value) => {
                    const chosen =
                      value === null ? !!a?.unknown : a?.value === value
                    return (
                      <button
                        type="button"
                        key={String(value)}
                        aria-pressed={chosen}
                        onClick={() =>
                          change(
                            chosen ? null : value,
                            !chosen && value === null,
                          )
                        }
                      >
                        {value === null
                          ? tr('Không rõ', 'Not sure')
                          : value
                            ? tr('Có', 'Yes')
                            : tr('Không', 'No')}
                      </button>
                    )
                  })}
                </div>
                {hint && <small>{hint}</small>}
              </div>
            )
          return (
            <div
              key={f.code}
              className={
                'od-field' + (f.kind === 'LONG_TEXT' ? ' od-wide' : '')
              }
            >
              <div className="od-bar">
                <span>
                  {tr(f.nameVi, f.nameEn)}
                  {f.unit ? ' (' + f.unit + ')' : ''}
                  {b.required ? ' *' : ''}
                </span>
                <Checkbox
                  checked={!!a?.unknown}
                  onChange={(e) => change(null, e.target.checked)}
                >
                  {tr('Không rõ', 'Unknown')}
                </Checkbox>
              </div>
              {!a?.unknown && (
                <Control f={f} v={a?.value ?? null} on={change} tr={tr} />
              )}
              {hint && !a?.unknown && <small>{hint}</small>}
            </div>
          )
        })}
      </div>
    </>
  )
}

function OptionIllustration({ field, kind }: { field: string; kind: string }) {
  if (
    field === 'SURFACE' &&
    ['grass', 'artificial turf', 'concrete'].includes(kind)
  ) {
    const concrete = kind === 'concrete'
    return (
      <svg width="48" height="28" viewBox="0 0 48 28" aria-hidden="true">
        <path
          d="M8 6H40L47 25H1Z"
          fill={concrete ? '#94a3b8' : kind === 'grass' ? '#75b34b' : '#148574'}
        />
        {kind === 'artificial turf' && (
          <path
            d="M14 6L10 25M24 6V25M34 6L38 25"
            stroke="#ffffff"
            strokeOpacity=".2"
            strokeWidth="5"
          />
        )}
        {kind === 'grass' && (
          <path
            d="M13 7L10 2M14 7L17 1M32 7L30 3M33 7L36 2"
            stroke="#528d32"
            strokeWidth="2"
          />
        )}
        <path d="M6 15H42M24 6V25" stroke="white" />
        <ellipse cx="24" cy="15" rx="6" ry="4" stroke="white" fill="none" />
      </svg>
    )
  }
  if (field === 'SPACE' && ['indoor', 'outdoor'].includes(kind)) {
    return (
      <svg width="48" height="28" viewBox="0 0 48 28" aria-hidden="true">
        {kind === 'outdoor' ? (
          <circle cx="34" cy="7" r="6" fill="#f6b737" />
        ) : (
          <path
            d="M5 24V10L24 2L43 10V24"
            stroke="#396799"
            strokeWidth="2.5"
            fill="#dfedff"
          />
        )}
        <path d="M10 16H38L44 26H4Z" fill="#2c9879" />
        <path d="M24 16V26M7 21H41" stroke="white" />
      </svg>
    )
  }
  if (field === 'ROOF') {
    const roofs: Record<string, string> = {
      flat: 'M4 10H44',
      pitched: 'M3 16L24 3L45 16',
      domed: 'M4 16 Q24 -10 44 16',
    }
    if (roofs[kind])
      return (
        <svg width="44" height="26" viewBox="0 0 48 28" aria-hidden="true">
          <path
            d="M8 16V25H40V16"
            stroke="currentColor"
            strokeWidth="2"
            fill="none"
          />
          <path
            d={roofs[kind]}
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            fill="none"
          />
        </svg>
      )
  }
  if (field === 'DENSITY') {
    const trees: Record<string, number[]> = {
      sparse: [9, 39],
      moderate: [6, 24, 42],
      dense: [6, 15, 24, 33, 42],
    }
    if (trees[kind])
      return (
        <svg width="44" height="26" viewBox="0 0 48 28" aria-hidden="true">
          {trees[kind].map((x) => (
            <g key={x}>
              <path d={`M${x} 15v10`} stroke="currentColor" strokeWidth="2" />
              <circle
                cx={x}
                cy="11"
                r="6"
                fill="currentColor"
                fillOpacity=".25"
                stroke="currentColor"
              />
            </g>
          ))}
        </svg>
      )
  }
  if (field !== 'TERRAIN') return <ObjectPictogram kind={kind} />
  const flat = kind === 'flat',
    hill = kind === 'hilly'
  return (
    <svg viewBox="0 0 48 28" width="44" height="26" aria-hidden="true">
      <circle cx="36" cy="6" r="4" fill="#f3b74c" />
      <path
        d={
          flat
            ? 'M2 17H46V25H2Z'
            : hill
              ? 'M2 23L17 5L28 17L35 12L46 23V25H2Z'
              : 'M2 18L11 9L20 17H30L38 12L46 17V25H2Z'
        }
        fill="currentColor"
        fillOpacity=".15"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinejoin="round"
      />
    </svg>
  )
}
