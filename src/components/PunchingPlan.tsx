import './PunchingPlan.css'
import type { CSSProperties } from 'react'
import {
  formatPlanDimension,
  getPunchingPlanGeometry,
  getPunchingReinforcementBars,
  PUNCHING_PLAN_COLORS,
} from '../lib/punching-plan'
import type { PlanShape } from '../lib/punching-plan'
import type { PunchingPlanDiagram } from '../modules/types'

type PunchingPlanProps = {
  diagram: PunchingPlanDiagram
}

type OutlineProps = {
  diagram: PunchingPlanDiagram
  shape: PlanShape
  centerX: number
  centerY: number
  scale: number
  className: string
  open?: boolean
}

function Outline({
  diagram,
  shape,
  centerX,
  centerY,
  scale,
  className,
  open = false,
}: OutlineProps) {
  const width = shape.width * scale
  const height = shape.height * scale

  if (diagram.shape === 'circle') {
    return (
      <circle
        className={className}
        cx={centerX}
        cy={centerY}
        r={width / 2}
      />
    )
  }

  if (diagram.shape === 'wall-end' && open) {
    const left = centerX - width / 2
    const right = centerX + width / 2
    const top = centerY - height / 2
    const bottom = centerY + height / 2

    return (
      <path
        className={className}
        d={`M ${left} ${top} L ${right} ${top} L ${right} ${bottom} L ${left} ${bottom}`}
        fill="none"
      />
    )
  }

  return (
    <rect
      className={className}
      x={centerX - width / 2}
      y={centerY - height / 2}
      width={width}
      height={height}
    />
  )
}

type HorizontalDimensionProps = {
  x1: number
  x2: number
  y: number
  sourceY1?: number
  sourceY2?: number
  label: string
}

function HorizontalDimension({
  x1,
  x2,
  y,
  sourceY1,
  sourceY2,
  label,
}: HorizontalDimensionProps) {
  const tick = 4
  return (
    <g className="punching-plan__dimension" aria-hidden="true">
      {sourceY1 !== undefined && (
        <line x1={x1} x2={x1} y1={sourceY1} y2={y + tick} />
      )}
      {sourceY2 !== undefined && (
        <line x1={x2} x2={x2} y1={sourceY2} y2={y + tick} />
      )}
      <line x1={x1} x2={x2} y1={y} y2={y} />
      <line x1={x1} x2={x1} y1={y - tick} y2={y + tick} />
      <line x1={x2} x2={x2} y1={y - tick} y2={y + tick} />
      <text x={(x1 + x2) / 2} y={y - 4} textAnchor="middle">
        {label}
      </text>
    </g>
  )
}

function ContourCallout({
  x1,
  y1,
  x2,
  y2,
  label,
  color,
}: {
  x1: number
  y1: number
  x2: number
  y2: number
  label: string
  color: string
}) {
  return (
    <g className="punching-plan__callout" style={{ color }} aria-hidden="true">
      <line x1={x1} y1={y1} x2={x2 - 9} y2={y2 - 4} />
      <circle cx={x1} cy={y1} r={2.2} />
      <text x={x2} y={y2}>{label}</text>
    </g>
  )
}

export function PunchingPlan({ diagram }: PunchingPlanProps) {
  const geometry = getPunchingPlanGeometry(diagram)
  const reinforcement = diagram.reinforcement
  const bars = getPunchingReinforcementBars(diagram)
  const detailedContours = Boolean(
    geometry.accounted && geometry.zone && geometry.outer,
  )
  const centerX = detailedContours ? 340 : 320
  const centerY = detailedContours ? 142 : 158
  const scale = Math.min(
    (detailedContours ? 400 : 330) / geometry.maxWidth,
    (detailedContours ? 190 : 220) / geometry.maxHeight,
  )
  const outlineProps = { diagram, centerX, centerY, scale }
  const isWallEnd = diagram.shape === 'wall-end'
  const columnLeft = centerX - (geometry.column.width * scale) / 2
  const columnRight = centerX + (geometry.column.width * scale) / 2
  const columnTop = centerY - (geometry.column.height * scale) / 2
  const columnBottom = centerY + (geometry.column.height * scale) / 2
  const centroidPositionX = centerX + geometry.centroidX * scale
  const planBottom = centerY + (geometry.maxHeight * scale) / 2
  const mainRight = centerX + (geometry.main.width * scale) / 2
  const zoneRight = geometry.zone
    ? centerX + (geometry.zone.width * scale) / 2
    : undefined
  const outerRight = geometry.outer
    ? centerX + (geometry.outer.width * scale) / 2
    : undefined
  const firstRowRight = reinforcement
    ? columnRight + reinforcement.firstOffset * scale
    : undefined
  const secondRowRight = reinforcement && reinforcement.rowOffsets.length > 1
    ? columnRight + reinforcement.rowOffsets[1] * scale
    : undefined
  const firstRowTopBars = bars
    .filter((bar) => bar.row === 0)
    .sort((left, right) => left.y - right.y || left.x - right.x)
  const minimumFirstRowY = firstRowTopBars[0]?.y ?? 0
  const topBars = diagram.shape === 'circle'
    ? firstRowTopBars.slice(0, 2)
    : firstRowTopBars
        .filter((bar) => Math.abs(bar.y - minimumFirstRowY) < 1e-6)
        .sort((left, right) => left.x - right.x)
  const spacingBars = topBars.length >= 2 ? [topBars[0], topBars[1]] : undefined
  const planStyle = {
    '--plan-background': PUNCHING_PLAN_COLORS.background,
    '--plan-grid': PUNCHING_PLAN_COLORS.grid,
    '--plan-frame': PUNCHING_PLAN_COLORS.frame,
    '--plan-column': PUNCHING_PLAN_COLORS.column,
    '--plan-main': PUNCHING_PLAN_COLORS.main,
    '--plan-accounted': PUNCHING_PLAN_COLORS.accounted,
    '--plan-zone': PUNCHING_PLAN_COLORS.zone,
    '--plan-zone-fill': PUNCHING_PLAN_COLORS.zoneFill,
    '--plan-outer': PUNCHING_PLAN_COLORS.outer,
    '--plan-bar-accounted': PUNCHING_PLAN_COLORS.barAccounted,
    '--plan-bar-outer': PUNCHING_PLAN_COLORS.barOuter,
    '--plan-dimension': PUNCHING_PLAN_COLORS.dimension,
    '--plan-axis': PUNCHING_PLAN_COLORS.axis,
  } as CSSProperties
  const contourCallouts = geometry.accounted && geometry.zone && geometry.outer
    ? [
        { shape: geometry.main, label: 'Основной контур', labelY: 72, fraction: -0.32, color: PUNCHING_PLAN_COLORS.main },
        { shape: geometry.accounted!, label: 'Учёт арматуры', labelY: 114, fraction: -0.12, color: PUNCHING_PLAN_COLORS.accounted },
        { shape: geometry.zone!, label: 'Зона армирования', labelY: 166, fraction: 0.12, color: PUNCHING_PLAN_COLORS.zone },
        { shape: geometry.outer!, label: 'Внешний контур', labelY: 214, fraction: 0.32, color: PUNCHING_PLAN_COLORS.outer },
      ].map((callout) => {
        const radius = callout.shape.width * scale / 2
        const y = centerY + callout.fraction * callout.shape.height * scale
        const dy = y - centerY
        const xOffset = diagram.shape === 'circle'
          ? Math.sqrt(Math.max(0, radius ** 2 - dy ** 2))
          : radius
        return { ...callout, x1: centerX + xOffset, y1: y }
      })
    : []

  return (
    <section className="punching-plan" style={planStyle} aria-labelledby="punching-plan-title">
      <div className="punching-plan__heading">
        <h4 id="punching-plan-title">Схема в плане</h4>
        <span>
          {isWallEnd
            ? 'Открытые контуры · пропорции сохранены'
            : 'Пропорции сохранены'}
        </span>
      </div>

      <div
        className="punching-plan__canvas"
        role="group"
        aria-label="Схема продавливания; на небольшом экране доступна горизонтальная прокрутка"
        tabIndex={0}
      >
      <svg
        className="punching-plan__svg"
        viewBox={reinforcement ? '0 0 680 390' : '0 0 680 316'}
        role="img"
        aria-labelledby="punching-plan-svg-title punching-plan-svg-description"
        data-punching-plan={diagram.shape}
      >
        <title id="punching-plan-svg-title">
          {isWallEnd
            ? 'Торец пилона-стены и открытые контуры продавливания в плане'
            : 'Колонна и контуры продавливания в плане'}
        </title>
        <desc id="punching-plan-svg-description">
          {isWallEnd
            ? `Пилон-стена и незамкнутые со стороны продолжения стены контуры: основной на расстоянии половины рабочей высоты${geometry.outer ? ', контур учитываемой поперечной арматуры на расстоянии h0, граница зоны армирования и внешний расчётный контур' : ''}. Центр тяжести основного контура смещён к свободному торцу на ${geometry.centroidLabel}.`
            : `Соосные контуры: колонна, основной расчётный контур на расстоянии половины рабочей высоты от грани колонны${geometry.outer ? ', контур учитываемой поперечной арматуры на расстоянии h0, граница зоны армирования и внешний расчётный контур.' : '.'}`}
          {reinforcement
            ? ` Подобрана поперечная арматура диаметром ${reinforcement.diameter} мм. Закрашенные стержни учитываются в расчёте, незакрашенные расположены за пределами пирамиды продавливания.`
            : ''}
        </desc>

        <defs>
          <pattern id="punching-plan-grid" width="20" height="20" patternUnits="userSpaceOnUse">
            <path d="M 20 0 L 0 0 0 20" className="punching-plan__grid-line" />
          </pattern>
        </defs>
        <rect className="punching-plan__sheet" x={4} y={4} width={672} height={reinforcement ? 346 : 304} />
        <rect className="punching-plan__grid" x={4} y={4} width={672} height={reinforcement ? 346 : 304} fill="url(#punching-plan-grid)" />
        <path
          className="punching-plan__sheet-corners"
          d={reinforcement
            ? 'M 4 20 L 4 4 L 20 4 M 660 4 L 676 4 L 676 20 M 676 330 L 676 350 L 656 350 M 24 350 L 4 350 L 4 330'
            : 'M 4 20 L 4 4 L 20 4 M 660 4 L 676 4 L 676 20 M 676 288 L 676 308 L 656 308 M 24 308 L 4 308 L 4 288'}
        />
        <text className="punching-plan__sheet-title" x={20} y={25}>
          ПЛАН · РАЗМЕРЫ В ММ
        </text>

        <line
          className="punching-plan__axis"
          x1={centerX - (geometry.maxWidth * scale) / 2 - 18}
          x2={centerX + (geometry.maxWidth * scale) / 2 + 18}
          y1={centerY}
          y2={centerY}
        />
        <line
          className="punching-plan__axis"
          x1={centerX}
          x2={centerX}
          y1={centerY - (geometry.maxHeight * scale) / 2 - 18}
          y2={centerY + (geometry.maxHeight * scale) / 2 + 18}
        />

        {isWallEnd && (
          <g aria-hidden="true">
            <line
              className="punching-plan__wall-extension"
              x1={columnLeft - 32}
              x2={columnLeft}
              y1={columnTop}
              y2={columnTop}
            />
            <line
              className="punching-plan__wall-extension"
              x1={columnLeft - 32}
              x2={columnLeft}
              y1={columnBottom}
              y2={columnBottom}
            />
          </g>
        )}

        {geometry.outer && (
          <Outline
            {...outlineProps}
            shape={geometry.outer}
            className="punching-plan__outer"
            open={isWallEnd}
          />
        )}
        {geometry.zone && (
          <Outline
            {...outlineProps}
            shape={geometry.zone}
            className="punching-plan__zone"
            open={isWallEnd}
          />
        )}
        {geometry.accounted && (
          <Outline
            {...outlineProps}
            shape={geometry.accounted}
            className="punching-plan__accounted"
            open={isWallEnd}
          />
        )}
        <Outline
          {...outlineProps}
          shape={geometry.main}
          className="punching-plan__main"
          open={isWallEnd}
        />
        <Outline
          {...outlineProps}
          shape={geometry.column}
          className="punching-plan__column"
        />

        {bars.map((bar, index) => (
          <circle
            key={`${bar.row}-${index}`}
            className={`punching-plan__bar ${bar.accounted ? 'punching-plan__bar--accounted' : 'punching-plan__bar--outer'}`}
            cx={centerX + bar.x * scale}
            cy={centerY + bar.y * scale}
            r={bar.accounted ? 2.7 : 2.4}
            data-bar-row={bar.row}
            data-accounted={bar.accounted ? 'true' : 'false'}
          />
        ))}

        {contourCallouts.map((callout) => (
          <ContourCallout
            key={callout.label}
            x1={callout.x1}
            y1={callout.y1}
            x2={566}
            y2={callout.labelY}
            label={callout.label}
            color={callout.color}
          />
        ))}

        {isWallEnd && (
          <g aria-hidden="true">
            <circle
              className="punching-plan__centroid"
              cx={centroidPositionX}
              cy={centerY}
              r={4}
            />
            <text
              className="punching-plan__centroid-label"
              x={centroidPositionX + 8}
              y={centerY - 8}
            >
              Ц.Т.
            </text>
          </g>
        )}

        <text
          className="punching-plan__axis-label"
          x={centerX + (geometry.maxWidth * scale) / 2 + 24}
          y={centerY + 4}
        >
          X
        </text>
        <text
          className="punching-plan__axis-label"
          x={centerX - 4}
          y={centerY - (geometry.maxHeight * scale) / 2 - 24}
        >
          Y
        </text>

        {reinforcement && (
          <g>
            {spacingBars && (
              <HorizontalDimension
                x1={centerX + spacingBars[0].x * scale}
                x2={centerX + spacingBars[1].x * scale}
                y={centerY + spacingBars[0].y * scale - 15}
                sourceY1={centerY + spacingBars[0].y * scale - 5}
                sourceY2={centerY + spacingBars[1].y * scale - 5}
                label={`sw ≤ ${formatPlanDimension(reinforcement.tangentialSpacing)}`}
              />
            )}
            <HorizontalDimension
              x1={columnRight}
              x2={mainRight}
              y={planBottom + 20}
              sourceY1={planBottom}
              sourceY2={planBottom}
              label={`h0/2 = ${formatPlanDimension(diagram.h0 / 2)}`}
            />
            <HorizontalDimension
              x1={columnRight}
              x2={firstRowRight!}
              y={planBottom + 40}
              sourceY1={planBottom}
              sourceY2={planBottom}
              label={`s0 = ${formatPlanDimension(reinforcement.firstOffset)}`}
            />
            {secondRowRight !== undefined && (
              <HorizontalDimension
                x1={firstRowRight!}
                x2={secondRowRight}
                y={planBottom + 60}
                sourceY1={planBottom}
                sourceY2={planBottom}
                label={`sd = ${formatPlanDimension(reinforcement.radialSpacing)}`}
              />
            )}
            {zoneRight !== undefined && (
              <HorizontalDimension
                x1={columnRight}
                x2={zoneRight}
                y={planBottom + 80}
                sourceY1={planBottom}
                sourceY2={planBottom}
                label={`csw = ${formatPlanDimension(diagram.csw!)}`}
              />
            )}
            {zoneRight !== undefined && outerRight !== undefined && (
              <HorizontalDimension
                x1={zoneRight}
                x2={outerRight}
                y={planBottom + 100}
                sourceY1={planBottom}
                sourceY2={planBottom}
                label={`h0/2 = ${formatPlanDimension(diagram.h0 / 2)}`}
              />
            )}
          </g>
        )}
      </svg>
      </div>

      <ul className="punching-plan__legend">
        <li>
          <span className="plan-swatch plan-swatch--column" aria-hidden="true" />
          <span>{isWallEnd ? 'Пилон-стена' : 'Колонна'}</span>
          <strong>{geometry.column.label}</strong>
        </li>
        <li>
          <span className="plan-swatch plan-swatch--main" aria-hidden="true" />
          <span>Основной контур · 0,5h0 от грани</span>
          <strong>{geometry.main.label}</strong>
        </li>
        {geometry.accounted && (
          <li>
            <span className="plan-swatch plan-swatch--accounted" aria-hidden="true" />
            <span>Контур учёта арматуры · h0 от грани</span>
            <strong>{geometry.accounted.label}</strong>
          </li>
        )}
        {isWallEnd && (
          <li>
            <span className="plan-swatch plan-swatch--centroid" aria-hidden="true" />
            <span>Центр тяжести основного контура</span>
            <strong>{geometry.centroidLabel}</strong>
          </li>
        )}
        {reinforcement && (
          <>
            <li>
              <span className="plan-swatch plan-swatch--bar-accounted" aria-hidden="true" />
              <span>Учитываемые стержни и ряды</span>
              <strong>
                Ø{formatPlanDimension(reinforcement.diameter)} мм · nуч = {reinforcement.accountedRows}
              </strong>
            </li>
            <li>
              <span className="plan-swatch plan-swatch--bar-outer" aria-hidden="true" />
              <span>Ряды за пирамидой продавливания</span>
              <strong>
                Всего {reinforcement.rowOffsets.length} рядов · s0 = {formatPlanDimension(reinforcement.firstOffset)} мм · sd = {formatPlanDimension(reinforcement.radialSpacing)} мм
              </strong>
            </li>
          </>
        )}
        {geometry.zone && (
          <li>
            <span className="plan-swatch plan-swatch--zone" aria-hidden="true" />
            <span>Граница зоны армирования</span>
            <strong>{geometry.zone.label}</strong>
          </li>
        )}
        {geometry.outer && (
          <li>
            <span className="plan-swatch plan-swatch--outer" aria-hidden="true" />
            <span>Внешний контур · 0,5h0 за зоной</span>
            <strong>{geometry.outer.label}</strong>
          </li>
        )}
      </ul>
    </section>
  )
}
