import type { CSSProperties } from 'react'
import './PunchingHoleSection.css'
import {
  analyzePunchingDiagram,
} from '../lib/punching-holes'
import type { PunchingContourPart } from '../lib/punching-holes'
import {
  formatPlanDimension,
  getPunchingPlanGeometry,
  PUNCHING_PLAN_COLORS,
} from '../lib/punching-plan'
import type {
  PunchingHole,
  PunchingPlanDiagram,
} from '../modules/types'

const format = (value: number) => formatPlanDimension(value)

function holePosition(hole: PunchingHole) {
  const dimensions = hole.shape === 'circle'
    ? `Ø ${format(hole.diameter!)} мм`
    : `${format(hole.width!)} × ${format(hole.height!)} мм`
  return `${dimensions}; X = ${format(hole.x)} мм; Y = ${format(hole.y)} мм`
}

export function PunchingHoleSection({ diagram }: { diagram: PunchingPlanDiagram }) {
  const holes = diagram.holes ?? []
  if (holes.length === 0) return null

  const analysis = analyzePunchingDiagram(diagram)
  const plan = getPunchingPlanGeometry(diagram)
  const worldPoints = holes.flatMap((hole) => {
    const halfWidth = hole.shape === 'circle' ? hole.diameter! / 2 : hole.width! / 2
    const halfHeight = hole.shape === 'circle' ? hole.diameter! / 2 : hole.height! / 2
    return [
      { x: hole.x - halfWidth, y: hole.y - halfHeight },
      { x: hole.x + halfWidth, y: hole.y + halfHeight },
    ]
  })
  const minimumX = Math.min(-plan.maxWidth / 2, ...worldPoints.map((point) => point.x))
  const maximumX = Math.max(plan.maxWidth / 2, ...worldPoints.map((point) => point.x))
  const minimumY = Math.min(-plan.maxHeight / 2, ...worldPoints.map((point) => point.y))
  const maximumY = Math.max(plan.maxHeight / 2, ...worldPoints.map((point) => point.y))
  const worldWidth = Math.max(1, maximumX - minimumX)
  const worldHeight = Math.max(1, maximumY - minimumY)
  const scale = Math.min(660 / worldWidth, 270 / worldHeight)
  const originX = 50 + (0 - minimumX) * scale + (660 - worldWidth * scale) / 2
  const originY = 48 + (0 - minimumY) * scale + (270 - worldHeight * scale) / 2
  const point = (x: number, y: number) => ({
    x: originX + x * scale,
    y: originY + y * scale,
  })
  const axisLeft = point(minimumX, 0).x - 12
  const axisRight = point(maximumX, 0).x + 12
  const axisTop = point(0, minimumY).y - 12
  const axisBottom = point(0, maximumY).y + 12
  const pathInView = (part: PunchingContourPart) => {
    if (part.kind === 'line') {
      const first = point(part.x1, part.y1)
      const second = point(part.x2, part.y2)
      return `M ${first.x} ${first.y} L ${second.x} ${second.y}`
    }
    const start = point(
      part.radius * Math.cos(part.startAngle),
      part.radius * Math.sin(part.startAngle),
    )
    const end = point(
      part.radius * Math.cos(part.endAngle),
      part.radius * Math.sin(part.endAngle),
    )
    const largeArc = part.endAngle - part.startAngle > Math.PI ? 1 : 0
    const radius = part.radius * scale
    return `M ${start.x} ${start.y} A ${radius} ${radius} 0 ${largeArc} 1 ${end.x} ${end.y}`
  }
  const columnWidth = plan.column.width * scale
  const columnHeight = plan.column.height * scale
  const centroid = point(analysis.main.centroidX, analysis.main.centroidY)
  const accountedCount = holes.filter((hole) => hole.accounted).length
  const style = {
    '--holes-main': PUNCHING_PLAN_COLORS.main,
    '--holes-excluded': PUNCHING_PLAN_COLORS.zone,
    '--holes-outer': PUNCHING_PLAN_COLORS.outer,
    '--holes-column': PUNCHING_PLAN_COLORS.column,
    '--holes-grid': PUNCHING_PLAN_COLORS.grid,
    '--holes-frame': PUNCHING_PLAN_COLORS.frame,
    '--holes-background': PUNCHING_PLAN_COLORS.background,
    '--holes-zone-fill': PUNCHING_PLAN_COLORS.zoneFill,
    '--holes-dimension': PUNCHING_PLAN_COLORS.dimension,
    '--holes-axis': PUNCHING_PLAN_COLORS.axis,
  } as CSSProperties

  return (
    <section
      className="punching-holes"
      style={style}
      aria-labelledby="punching-holes-title"
      data-hole-count={holes.length}
      data-accounted-count={accountedCount}
    >
      <div className="punching-holes__heading">
        <div>
          <p className="technical-label">Раздел A4 · рис. 4.8</p>
          <h4 id="punching-holes-title">Расчётное сечение с отверстиями</h4>
        </div>
        <span>6h = {format(6 * diagram.slabThickness)} мм</span>
      </div>

      <div
        className="punching-holes__canvas"
        role="group"
        aria-label="Чертёж расчётного сечения с отверстиями; на небольшом экране доступна горизонтальная прокрутка"
        tabIndex={0}
      >
        <svg
          className="punching-holes__svg"
          viewBox="0 0 760 360"
          role="img"
          aria-labelledby="punching-holes-svg-title punching-holes-svg-description"
        >
          <title id="punching-holes-svg-title">Активные и исключённые участки расчётного контура</title>
          <desc id="punching-holes-svg-description">
            Показаны грузовая площадка, {holes.length} отверстий, активные и исключённые участки основного
            {analysis.outer ? ' и внешнего' : ''} расчётного контура. Учитывается {accountedCount} отверстий.
            Касательные проведены из центра тяжести площадки передачи нагрузки.
          </desc>
          <defs>
            <pattern id="punching-holes-grid" width="20" height="20" patternUnits="userSpaceOnUse">
              <path d="M 20 0 L 0 0 0 20" className="punching-holes__grid-line" />
            </pattern>
            <pattern id="punching-holes-hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="7" height="7" className="punching-holes__hatch-background" />
              <line x1="0" y1="0" x2="0" y2="7" className="punching-holes__hatch-line" />
            </pattern>
          </defs>
          <rect className="punching-holes__sheet" x="4" y="4" width="752" height="344" />
          <rect className="punching-holes__grid" x="4" y="4" width="752" height="344" fill="url(#punching-holes-grid)" />
          <text className="punching-holes__sheet-title" x="20" y="25">РАСЧЁТНОЕ СЕЧЕНИЕ · РАЗМЕРЫ В ММ</text>

          <line className="punching-holes__axis" x1={axisLeft} x2={axisRight} y1={originY} y2={originY} />
          <line className="punching-holes__axis" x1={originX} x2={originX} y1={axisTop} y2={axisBottom} />

          {analysis.outer && (
            <g data-contour="outer">
              {analysis.outer.parts.map((part, index) => (
                <path
                  key={index}
                  className={`punching-holes__outer-part ${part.active ? '' : 'punching-holes__outer-part--excluded'}`}
                  d={pathInView(part)}
                />
              ))}
            </g>
          )}

          {analysis.holeGeometry.map((detail, index) => {
            if (!holes[index].accounted) return null
            return detail.tangentRays.map((ray, rayIndex) => {
              const end = point(ray.x, ray.y)
              return (
                <line
                  key={`${detail.hole.id}-${rayIndex}`}
                  className="punching-holes__tangent"
                  x1={originX}
                  y1={originY}
                  x2={end.x}
                  y2={end.y}
                />
              )
            })
          })}

          {diagram.shape === 'circle' ? (
            <circle className="punching-holes__column" cx={originX} cy={originY} r={columnWidth / 2} />
          ) : (
            <rect
              className="punching-holes__column"
              x={originX - columnWidth / 2}
              y={originY - columnHeight / 2}
              width={columnWidth}
              height={columnHeight}
            />
          )}

          <g data-contour="main">
            {analysis.main.parts.map((part, index) => (
              <path
                key={index}
                className={`punching-holes__main-part ${part.active ? 'punching-holes__main-part--active' : 'punching-holes__main-part--excluded'}`}
                d={pathInView(part)}
                data-active={part.active ? 'true' : 'false'}
              />
            ))}
          </g>

          {holes.map((hole, index) => {
            const center = point(hole.x, hole.y)
            return (
              <g key={hole.id} className={hole.accounted ? 'punching-hole punching-hole--accounted' : 'punching-hole'}>
                {hole.shape === 'circle' ? (
                  <circle
                    className="punching-hole__shape"
                    cx={center.x}
                    cy={center.y}
                    r={hole.diameter! * scale / 2}
                  />
                ) : (
                  <rect
                    className="punching-hole__shape"
                    x={center.x - hole.width! * scale / 2}
                    y={center.y - hole.height! * scale / 2}
                    width={hole.width! * scale}
                    height={hole.height! * scale}
                  />
                )}
                <text className="punching-hole__number" x={center.x} y={center.y + 4} textAnchor="middle">
                  {index + 1}
                </text>
              </g>
            )
          })}

          <g aria-hidden="true">
            <text className="punching-holes__axis-label" x={axisRight + 6} y={originY + 4}>X</text>
            <text className="punching-holes__axis-label" x={originX - 3} y={axisTop - 6}>Y</text>
          </g>

          {analysis.hasAccountedHoles && (
            <g aria-hidden="true">
              <circle className="punching-holes__centroid" cx={centroid.x} cy={centroid.y} r="4" />
              <text className="punching-holes__centroid-label" x={centroid.x + 8} y={centroid.y - 7}>Ц.Т. контура</text>
            </g>
          )}
        </svg>
      </div>

      <ul className="punching-holes__legend">
        <li><i className="holes-swatch holes-swatch--active" />Активные участки: u = {format(analysis.main.perimeter)} мм</li>
        <li><i className="holes-swatch holes-swatch--excluded" />Исключено из основного контура: {format(analysis.main.excludedLength)} мм</li>
        {analysis.outer && <li><i className="holes-swatch holes-swatch--outer" />Внешний контур: uout = {format(analysis.outer.perimeter)} мм</li>}
        <li><i className="holes-swatch holes-swatch--hole" />Пронумерованные отверстия и касательные</li>
      </ul>

      <div className="punching-holes__table-wrap">
        <table className="punching-holes__table">
          <caption>Условия и результаты учёта отверстий</caption>
          <thead>
            <tr>
              <th scope="col">Отверстие</th>
              <th scope="col">Положение и размеры</th>
              <th scope="col">gap, мм</th>
              <th scope="col">6h, мм</th>
              <th scope="col">Учитывается</th>
              <th scope="col">Δu, мм</th>
              <th scope="col">Δuout, мм</th>
              <th scope="col">Причина</th>
            </tr>
          </thead>
          <tbody>
            {holes.map((hole, index) => (
              <tr key={hole.id} data-hole-accounted={hole.accounted ? 'true' : 'false'}>
                <td data-label="Отверстие"><strong>№ {index + 1}</strong></td>
                <td data-label="Положение и размеры">{holePosition(hole)}</td>
                <td data-label="gap, мм">{format(hole.gap)}</td>
                <td data-label="6h, мм">{format(hole.influenceLimit)}</td>
                <td data-label="Учитывается">
                  <strong className={hole.accounted ? 'hole-status hole-status--yes' : 'hole-status'}>
                    {hole.accounted ? 'Да' : 'Нет'}
                  </strong>
                </td>
                <td data-label="Δu, мм">{format(hole.excludedLength)}</td>
                <td data-label="Δuout, мм">{hole.outerExcludedLength === undefined ? '—' : format(hole.outerExcludedLength)}</td>
                <td data-label="Причина">{hole.status.replace(/^(Да|Нет) — /, '')}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="punching-holes__note">
        Δu и Δuout — индивидуальные длины в секторах касательных. При пересечении секторов
        общие участки в расчёте исключаются один раз, поэтому сумма значений по строкам может
        быть больше фактического уменьшения периметра.
      </p>
    </section>
  )
}
