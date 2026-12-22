import { useState } from 'react'
import { coversPoint } from './pointCoverage'
import { Button, Input } from 'antd'
import { projection } from '../objects/GeometryEditor'
import type { Geometry, Tr } from '../objects/draft'
import type { Application } from './contract'

type Points = Application['focusPoints']
export function FocusEditor({
  geometry,
  points,
  change,
  tr,
  disabled,
}: {
  geometry: Geometry
  points: Points
  change: (p: Points, text?: boolean) => void
  tr: Tr
  disabled: boolean
}) {
  const [moving, move] = useState('')
  const { geo, path, screen } = projection([geometry])
  return (
    <details open={points.some((p) => !coversPoint(geometry, p)) || undefined}>
      <summary>
        {tr('Điểm quan tâm', 'Points of interest')} ({points.length}/5)
      </summary>
      <p>
        {moving
          ? tr(
              'Chọn vị trí mới trong vùng tô màu.',
              'Choose a new spot in the shaded area.',
            )
          : tr(
              'Chạm vào vùng tô màu để thêm điểm.',
              'Tap the shaded area to add a point.',
            )}
      </p>
      <svg
        viewBox="0 0 720 420"
        style={{ width: '100%', background: '#f5f8fc' }}
        aria-label={tr('Phạm vi đối tượng', 'Object boundary')}
      >
        <path
          d={path(geometry)}
          fillRule="evenodd"
          fill="#cae2ff"
          stroke="#2672bd"
          pointerEvents="fill"
          style={{ cursor: 'crosshair' }}
          onClick={(e) => {
            if (disabled || (!moving && points.length >= 5)) return
            const matrix = e.currentTarget.getScreenCTM()
            if (!matrix) return
            const { x, y } = new DOMPoint(e.clientX, e.clientY).matrixTransform(
              matrix.inverse(),
            )
            const [longitude, latitude] = geo([x, y])
            change(
              moving
                ? points.map((p) =>
                    p.id === moving ? { ...p, longitude, latitude } : p,
                  )
                : [
                    ...points,
                    {
                      id: crypto.randomUUID(),
                      longitude,
                      latitude,
                      description: '',
                      position: points.length,
                    },
                  ],
            )
            move('')
          }}
        />
        {points.map((p, i) => {
          const [x, y] = screen([p.longitude, p.latitude])
          return (
            <g key={p.id} pointerEvents="none">
              <circle
                cx={x}
                cy={y}
                r={15}
                fill={moving === p.id ? '#c85000' : '#165cc0'}
              />
              <text textAnchor="middle" x={x} y={y + 6} fill="white">
                {i + 1}
              </text>
            </g>
          )
        })}
      </svg>
      {points.map((p, i) => (
        <section key={p.id}>
          {!coversPoint(geometry, p) && (
            <strong role="alert">
              {tr(
                'Ngoài phạm vi. Di chuyển hoặc gỡ điểm này.',
                'Outside scope. Move or remove this point.',
              )}
            </strong>
          )}
          <small>
            {i + 1} · {p.latitude.toFixed(6)}, {p.longitude.toFixed(6)}
          </small>
          <Input
            disabled={disabled}
            placeholder={tr('Mô tả điểm', 'Point description')}
            maxLength={500}
            value={p.description ?? ''}
            onChange={(e) =>
              change(
                points.map((pt) =>
                  pt === p ? { ...pt, description: e.target.value } : pt,
                ),
                true,
              )
            }
          />
          <Button
            disabled={disabled}
            onClick={() => move(moving === p.id ? '' : p.id)}
          >
            {moving === p.id ? tr('Hủy', 'Cancel') : tr('Di chuyển', 'Move')}
          </Button>
          <Button
            disabled={disabled}
            danger
            onClick={() => {
              move('')
              change(
                points
                  .filter((pt) => pt !== p)
                  .map((pt, position) => ({ ...pt, position })),
              )
            }}
          >
            {tr('Xóa điểm', 'Remove point')}
          </Button>
        </section>
      ))}
    </details>
  )
}
