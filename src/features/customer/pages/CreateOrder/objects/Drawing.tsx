import { useState } from 'react'
import { Button, InputNumber, Segmented, Select } from 'antd'
import { useI18n } from '../../../../../shared/i18n'
import { MonitoringAreaMap } from '../components/MonitoringAreaMap'
import { monitoringAreaMessages } from '../components/MonitoringArea.messages'
import {
  circleCoverageArea,
  closeCoverageRing,
  coverageAreaMetrics,
  isValidCoverageArea,
} from '../../../lib/createOrder/coverageGeometry'
import type {
  GeoPosition,
  CoverageAreaGeometry,
} from '../../../lib/createOrder/types'
import { polygons } from './draft'
import { nextObjectName } from './objectName'
import type { Body, Item, Shape, Selection, Tr } from './draft'
type Sketch = {
  geometry: CoverageAreaGeometry | null
  center: GeoPosition | null
  radius: number
}
const blank: Sketch = { geometry: null, center: null, radius: 10 }
export function Drawing({
  body,
  catalog,
  tr,
  add,
  existing,
  cancel,
}: {
  body: Body
  catalog: Selection
  tr: Tr
  existing?: Item
  add: (item: Item) => void
  cancel: () => void
}) {
  const { t } = useI18n(monitoringAreaMessages)
  const types = catalog.types.filter((x) => x.allowManual)
  const [code, setCode] = useState(existing?.typeCode ?? types[0]?.code)
  const type = types.find((x) => x.code === code)
  const [shape, setShape] = useState<Shape>('POLYGON')
  const [history, setHistory] = useState([blank])
  const [index, setIndex] = useState(0)
  const sketch = history[index]
  function push(next: Sketch) {
    const updated = [...history.slice(0, index + 1), next].slice(-110)
    setHistory(updated)
    setIndex(updated.length - 1)
  }
  const geometry = sketch.geometry
  const metrics = coverageAreaMetrics(geometry)
  const valid =
    isValidCoverageArea(geometry) && !!metrics && metrics.vertexCount <= 100
  const label =
    shape === 'POLYGON'
      ? tr(
          'Chọn các đỉnh rồi bấm lại điểm đầu để khép kín.',
          'Select vertices, then click the first point to close.',
        )
      : shape === 'CIRCLE'
        ? tr('Chọn tâm trên bản đồ.', 'Click the map to place the center.')
        : tr(
            'Kéo từ góc này đến góc đối diện.',
            'Drag between opposite corners.',
          )
  return (
    <div className="od-panel">
      <div className="od-bar">
        <Select
          disabled={!!existing}
          aria-label={tr('Loại đối tượng', 'Object type')}
          style={{ minWidth: 200 }}
          options={types.map((x) => ({
            label: tr(x.nameVi, x.nameEn),
            value: x.code,
          }))}
          value={code}
          onChange={setCode}
        />
        <Segmented<Shape>
          options={[
            { label: tr('Đa giác', 'Polygon'), value: 'POLYGON' },
            { label: tr('Chữ nhật', 'Rectangle'), value: 'RECTANGLE' },
            { label: tr('Hình tròn', 'Circle'), value: 'CIRCLE' },
          ]}
          value={shape}
          onChange={(s) => {
            setShape(s)
            setHistory([blank])
            setIndex(0)
          }}
        />
        {shape === 'CIRCLE' && (
          <label>
            {tr('Bán kính (m)', 'Radius (m)')}{' '}
            <InputNumber
              min={1}
              value={sketch.radius}
              onChange={(r) => {
                if (r)
                  push({
                    ...sketch,
                    radius: r,
                    geometry: sketch.center
                      ? circleCoverageArea(sketch.center, r)
                      : null,
                  })
              }}
            />
          </label>
        )}
      </div>
      <p>
        {label}{' '}
        {tr(
          'Đường xanh lá là ranh giới khu vực.',
          'Stay inside the green boundary.',
        )}
      </p>
      <MonitoringAreaMap
        boundary={body.area.coverageArea}
        drawings={body.objects
          .filter((o) => o.id !== existing?.id)
          .flatMap((x) => polygons(x.geometry))}
        latitude=""
        longitude=""
        locationSelected={false}
        areaShape={shape}
        area={geometry}
        circleCenter={sketch.center}
        radiusM={sketch.radius}
        interactionMode="area"
        addVertexMode={false}
        selectedVertex={null}
        label={t.mapLabel}
        streetLabel={t.street}
        satelliteLabel={t.satellite}
        tileErrorLabel={t.tileError}
        tileLoadingLabel={t.tileLoading}
        attributionLabel={t.attributionLabel}
        undoLabel={t.undo}
        redoLabel={t.redo}
        deleteAreaLabel={t.deleteArea}
        canUndo={index > 0}
        canRedo={index < history.length - 1}
        canDeleteArea={!!geometry}
        onPickLocation={() => {}}
        onSelectVertex={() => {}}
        onAddVertex={() => {}}
        onAreaChange={(g, center) =>
          push({ ...sketch, geometry: g, center: center ?? null })
        }
        onUndo={() => setIndex(index - 1)}
        onRedo={() => setIndex(index + 1)}
        onDeleteArea={() => push(blank)}
      />
      <div className="od-bar">
        {metrics && (
          <span>
            {metrics.areaM2.toFixed(1)} m² · {metrics.vertexCount}/100{' '}
            {tr('đỉnh', 'vertices')}
          </span>
        )}
        {geometry && shape === 'POLYGON' && !valid && metrics && (
          <Button
            onClick={() =>
              push({
                ...sketch,
                geometry: {
                  type: 'Polygon',
                  coordinates: [closeCoverageRing(geometry.coordinates[0])],
                },
              })
            }
          >
            {tr('Khép kín', 'Close polygon')}
          </Button>
        )}
        <Button onClick={cancel}>{tr('Hủy vẽ', 'Cancel')}</Button>
        <Button
          type="primary"
          disabled={!valid || !type}
          onClick={() => {
            if (type && valid)
              add({
                id: crypto.randomUUID(),
                name: nextObjectName(
                  tr(type.nameVi, type.nameEn),
                  body.objects,
                ),
                description: '',
                shape,
                typeCode: type.code,
                geometry,
                answers: {},
              })
          }}
        >
          {existing
            ? tr('Lưu hình mới', 'Save new shape')
            : tr('Thêm đối tượng', 'Add object')}
        </Button>
      </div>
    </div>
  )
}
