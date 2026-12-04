import './PunchingPlan.css'
import { getPunchingPlanGeometry } from '../lib/punching-plan'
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

export function PunchingPlan({ diagram }: PunchingPlanProps) {
  const geometry = getPunchingPlanGeometry(diagram)
  const centerX = 320
  const centerY = 158
  const scale = Math.min(
    330 / geometry.maxWidth,
    220 / geometry.maxHeight,
  )
  const outlineProps = { diagram, centerX, centerY, scale }
  const isWallEnd = diagram.shape === 'wall-end'
  const columnLeft = centerX - (geometry.column.width * scale) / 2
  const columnTop = centerY - (geometry.column.height * scale) / 2
  const columnBottom = centerY + (geometry.column.height * scale) / 2
  const centroidPositionX = centerX + geometry.centroidX * scale

  return (
    <section className="punching-plan" aria-labelledby="punching-plan-title">
      <div className="punching-plan__heading">
        <h4 id="punching-plan-title">Схема в плане</h4>
        <span>
          {isWallEnd
            ? 'Открытые контуры · пропорции сохранены'
            : 'Пропорции сохранены'}
        </span>
      </div>

      <svg
        className="punching-plan__svg"
        viewBox="0 0 640 316"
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
            ? `Пилон-стена и незамкнутые со стороны продолжения стены контуры: основной на расстоянии половины рабочей высоты${geometry.outer ? ', граница зоны поперечного армирования и внешний расчётный контур' : ''}. Центр тяжести основного контура смещён к свободному торцу на ${geometry.centroidLabel}.`
            : `Соосные контуры: колонна, основной расчётный контур на расстоянии половины рабочей высоты от грани колонны${geometry.outer ? ', граница зоны поперечного армирования и внешний расчётный контур.' : '.'}`}
        </desc>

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
      </svg>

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
        {isWallEnd && (
          <li>
            <span className="plan-swatch plan-swatch--centroid" aria-hidden="true" />
            <span>Центр тяжести основного контура</span>
            <strong>{geometry.centroidLabel}</strong>
          </li>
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
