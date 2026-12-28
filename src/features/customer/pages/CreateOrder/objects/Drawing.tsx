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

type DrawMode = Shape | 'POINT'

type Sketch = {
  geometry: CoverageAreaGeometry | null
  center: GeoPosition | null
  radius: number
}

const DEFAULT_POINT_RADIUS_M = 5
const DEFAULT_CIRCLE_RADIUS_M = 10

function blankSketch(mode: DrawMode): Sketch {
  return {
    geometry: null,
    center: null,
    radius: mode === 'POINT' ? DEFAULT_POINT_RADIUS_M : DEFAULT_CIRCLE_RADIUS_M,
  }
}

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
  const [mode, setMode] = useState<DrawMode>('POLYGON')
  const [history, setHistory] = useState<Sketch[]>([blankSketch('POLYGON')])
  const [index, setIndex] = useState(0)
  const sketch = history[index]
  const mapShape: Shape = mode === 'POINT' ? 'CIRCLE' : mode

  function push(next: Sketch) {
    const updated = [...history.slice(0, index + 1), next].slice(-110)
    setHistory(updated)
    setIndex(updated.length - 1)
  }

  const geometry = sketch.geometry
  const metrics = coverageAreaMetrics(geometry)
  const belowMinArea =
    !!metrics &&
    catalog.settings.manualMin > 0 &&
    metrics.areaM2 < catalog.settings.manualMin
  const valid =
    isValidCoverageArea(geometry) &&
    !!metrics &&
    metrics.vertexCount <= 100 &&
    !belowMinArea

  const label =
    mode === 'POINT'
      ? tr(
          'Chấm 1 điểm lên bản đồ để tạo vùng thao tác an toàn (mặc định bán kính 5 m). Có thể kéo tâm hoặc chỉnh bán kính.',
          'Click a point on the map to create a safety zone (default radius 5 m). Drag the center or adjust the radius.',
        )
      : mode === 'POLYGON'
        ? tr(
            'Chọn các đỉnh rồi bấm lại điểm đầu để khép kín.',
            'Select vertices, then click the first point to close.',
          )
        : mode === 'CIRCLE'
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
        <Segmented<DrawMode>
          options={[
            { label: tr('Đa giác', 'Polygon'), value: 'POLYGON' },
            { label: tr('Chữ nhật', 'Rectangle'), value: 'RECTANGLE' },
            { label: tr('Hình tròn', 'Circle'), value: 'CIRCLE' },
            { label: tr('Chấm điểm', 'Point pin'), value: 'POINT' },
          ]}
          value={mode}
          onChange={(nextMode) => {
            setMode(nextMode)
            setHistory([blankSketch(nextMode)])
            setIndex(0)
          }}
        />
        {(mode === 'CIRCLE' || mode === 'POINT') && (
          <label>
            {mode === 'POINT'
              ? tr('Bán kính an toàn (m)', 'Safety radius (m)')
              : tr('Bán kính (m)', 'Radius (m)')}{' '}
            <InputNumber
              aria-label={
                mode === 'POINT'
                  ? tr('Bán kính an toàn (m)', 'Safety radius (m)')
                  : tr('Bán kính (m)', 'Radius (m)')
              }
              min={1}
              max={500}
              value={sketch.radius}
              onChange={(r) => {
                if (typeof r === 'number' && Number.isFinite(r) && r >= 1) {
                  push({
                    ...sketch,
                    radius: r,
                    geometry: sketch.center
                      ? circleCoverageArea(sketch.center, r)
                      : null,
                  })
                }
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
        areaShape={mapShape}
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
        onDeleteArea={() => push(blankSketch(mode))}
      />
      <div className="od-bar">
        {metrics && (
          <span>
            {mode === 'CIRCLE' || mode === 'POINT'
              ? `${tr('Bán kính', 'Radius')} ${sketch.radius} m · ${metrics.areaM2.toFixed(1)} m²`
              : `${metrics.areaM2.toFixed(1)} m² · ${metrics.vertexCount}/100 ${tr('đỉnh', 'vertices')}`}
            {belowMinArea
              ? ` · ${tr('Tối thiểu', 'Min')} ${catalog.settings.manualMin} m²`
              : ''}
          </span>
        )}
        {geometry && mode === 'POLYGON' && !valid && metrics && (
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
                shape: mapShape,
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
