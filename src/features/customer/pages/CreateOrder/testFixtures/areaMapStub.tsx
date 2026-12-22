import type { MapItemLayer } from '../components/MonitoringAreaMap'

/** Stands in for the Leaflet map: tests drive the clicks it would report through `map.layer`. */
export const map: { layer: MapItemLayer | null } = { layer: null }

export function MonitoringAreaMap(props: {
  itemLayer?: MapItemLayer
  onUnavailableTool?: (tool: 'undo' | 'redo' | 'delete') => void
}) {
  map.layer = props.itemLayer ?? null
  return (
    <div>
      {(['undo', 'redo', 'delete'] as const).map((tool) => (
        <button key={tool} onClick={() => props.onUnavailableTool?.(tool)}>{`map-${tool}`}</button>
      ))}
    </div>
  )
}
