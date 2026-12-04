import type { CalculationInput, CalculationResult } from "../engine/punching";
import { evaluateOpenings, type ContourElement } from "../engine/openings";
import type { ReinforcementSuggestion } from "../engine/reinforcement-design";
import { formatNumber } from "./format";
import { angleInSector, contourToSvgPath } from "./diagram-geometry";

interface PunchingDiagramProps {
  input: CalculationInput;
  result: CalculationResult;
  suggestion?: ReinforcementSuggestion | null;
}

interface BarPoint {
  x: number;
  y: number;
  considered: boolean;
}

interface RingLayout {
  distance: number;
  a: number;
  b: number;
  bars: BarPoint[];
}

function HorizontalDimension({ x1, x2, y, label, extensionY }: { x1: number; x2: number; y: number; label: string; extensionY?: number }) {
  const middle = (x1 + x2) / 2;
  return (
    <g className="diagram-dimension">
      {extensionY !== undefined ? (
        <>
          <line x1={x1} y1={extensionY} x2={x1} y2={y + 5} />
          <line x1={x2} y1={extensionY} x2={x2} y2={y + 5} />
        </>
      ) : null}
      <line x1={x1} y1={y} x2={x2} y2={y} />
      <line x1={x1} y1={y - 4} x2={x1} y2={y + 4} />
      <line x1={x2} y1={y - 4} x2={x2} y2={y + 4} />
      <text x={middle} y={y - 5} textAnchor="middle">{label}</text>
    </g>
  );
}

function VerticalDimension({ x, y1, y2, label }: { x: number; y1: number; y2: number; label: string }) {
  return (
    <g className="diagram-dimension">
      <line x1={x} y1={y1} x2={x} y2={y2} />
      <line x1={x - 4} y1={y1} x2={x + 4} y2={y1} />
      <line x1={x - 4} y1={y2} x2={x + 4} y2={y2} />
      <text x={x + 6} y={(y1 + y2) / 2 + 3}>{label}</text>
    </g>
  );
}

function createRingLayouts(input: CalculationInput, result: CalculationResult, isRectangular: boolean, baseA: number, baseB: number): RingLayout[] {
  if (!input.hasTransverse || !(result.h0 > 0) || !(input.zoneLength > 0) || !(input.firstRow > 0) || !(input.radialSpacing > 0) || !(input.spacing > 0)) return [];

  const rings: RingLayout[] = [];
  const isPylonEnd = input.columnShape === "pylonEnd";
  const maxBars = 700;
  let barCount = 0;

  for (let distance = input.firstRow, ringIndex = 0;
    distance <= input.zoneLength + 1e-6 && ringIndex < 40;
    distance = input.firstRow + ++ringIndex * input.radialSpacing) {
    const a = baseA + 2 * distance;
    const b = baseB + 2 * distance;
    const considered = distance >= result.h0 / 3 - 1e-6 && distance <= result.h0 + 1e-6;
    const bars: BarPoint[] = [];

    if (isRectangular || isPylonEnd) {
      const countX = Math.max(1, Math.ceil(a / input.spacing));
      const countY = Math.max(1, Math.ceil(b / input.spacing));
      for (let index = 0; index <= countX && barCount < maxBars; index += 1) {
        const x = -a / 2 + a * index / countX;
        bars.push({ x, y: -b / 2, considered }, { x, y: b / 2, considered });
        barCount += 2;
      }
      if (isPylonEnd) {
        // У торца арматура следует по двум горизонтальным сторонам и торцевой
        // вертикали; четвёртой стороны вдоль продолжения пилона нет.
        for (let index = 1; index < countY && barCount < maxBars; index += 1) {
          const y = -b / 2 + b * index / countY;
          bars.push({ x: a / 2, y, considered });
          barCount += 1;
        }
      } else {
        for (let index = 1; index < countY && barCount < maxBars; index += 1) {
          const y = -b / 2 + b * index / countY;
          bars.push({ x: -a / 2, y, considered }, { x: a / 2, y, considered });
          barCount += 2;
        }
      }
    } else {
      const radius = a / 2;
      const count = Math.max(4, Math.ceil(2 * Math.PI * radius / input.spacing));
      for (let index = 0; index < count && barCount < maxBars; index += 1) {
        const angle = 2 * Math.PI * index / count - Math.PI / 2 + (ringIndex % 2) * Math.PI / count;
        bars.push({ x: radius * Math.cos(angle), y: radius * Math.sin(angle), considered });
        barCount += 1;
      }
    }

    const locatedBars = bars.map((bar) => {
      const angle = Math.atan2(bar.y, bar.x);
      const insideExcludedSector = result.openings?.items.some((opening) => {
        if (!opening.considered || opening.tangents.length !== 2) return false;
        return angleInSector(angle, opening.tangents[0].angle, opening.tangents[1].angle);
      }) ?? false;
      return { ...bar, considered: bar.considered && !insideExcludedSector };
    });
    rings.push({ distance, a, b, bars: locatedBars });
    if (barCount >= maxBars) break;
  }

  return rings;
}

export function PunchingDiagram({ input, result, suggestion }: PunchingDiagramProps) {
  const isPreview = !input.hasTransverse && Boolean(suggestion);
  const schemeInput = input.hasTransverse ? input : suggestion?.input ?? input;
  const schemeResult = input.hasTransverse ? result : suggestion?.result ?? result;
  const isRectangular = input.columnShape === "rectangular";
  const isPylonEnd = input.columnShape === "pylonEnd";
  const isCircular = input.columnShape === "circular";
  const baseA = isCircular ? input.columnD : input.columnA;
  const baseB = isCircular || isPylonEnd ? baseA : input.columnB;
  const hasReinforcement = schemeInput.hasTransverse && schemeResult.h0 > 0 && schemeInput.zoneLength > 0;
  const extension = hasReinforcement ? schemeInput.zoneLength : 0;
  const effectiveA = baseA + 2 * schemeResult.h0;
  const effectiveB = baseB + 2 * schemeResult.h0;
  const zoneA = baseA + 2 * extension;
  const zoneB = baseB + 2 * extension;
  const outerA = baseA + 2 * extension + schemeResult.h0;
  const outerB = baseB + 2 * extension + schemeResult.h0;
  const maxA = Math.max(hasReinforcement ? outerA : 0, result.contourA, baseA, 1);
  const maxB = Math.max(hasReinforcement ? outerB : 0, result.contourB, baseB, 1);
  const scale = Math.min(450 / maxA, (hasReinforcement ? 285 : 245) / maxB);
  const cx = 325;
  const cy = hasReinforcement ? 225 : 190;
  const svgHeight = hasReinforcement ? 590 : 430;
  const width = (value: number) => Math.max(0, value * scale);
  const rect = (a: number, b: number) => ({
    x: cx - width(a) / 2,
    y: cy - width(b) / 2,
    width: width(a),
    height: width(b),
  });
  const base = rect(baseA, baseB);
  const contour = rect(result.contourA, result.contourB);
  const zone = rect(zoneA, zoneB);
  const outer = rect(outerA, outerB);
  const rings = createRingLayouts(schemeInput, schemeResult, isRectangular, baseA, baseB);
  const firstRing = rings[0];
  const secondRing = rings[1];
  const firstRingRect = firstRing ? rect(firstRing.a, firstRing.b) : null;
  const secondRingRect = secondRing ? rect(secondRing.a, secondRing.b) : null;
  const topPair = firstRing && (isRectangular || isPylonEnd)
    ? firstRing.bars.filter((bar) => Math.abs(bar.y + firstRing.b / 2) < 1e-6).sort((a, b) => a.x - b.x).slice(0, 2)
    : [];
  const calloutBar = rings.flatMap((ring) => ring.bars).find((bar) => bar.considered && bar.x > 0 && bar.y < 0);
  const effectiveOpenings = schemeInput.openings.length > 0 && schemeResult.h0 > 0
    ? evaluateOpenings(schemeInput.openings, {
      columnShape: schemeInput.columnShape,
      slabThickness: schemeInput.slabThickness,
      baseA,
      baseB,
      contourA: effectiveA,
      contourB: effectiveB,
    })
    : null;
  const toScreen = (point: { x: number; y: number }) => ({ x: cx + point.x * scale, y: cy - point.y * scale });
  const shape = (a: number, b: number, className: string, elements?: ContourElement[] | null) => {
    if (elements) {
      return <path d={contourToSvgPath(elements, toScreen)} className={`${className} diagram-open`} />;
    }
    if (isCircular) return <circle cx={cx} cy={cy} r={width(a) / 2} className={className} />;
    const outline = rect(a, b);
    if (isPylonEnd) {
      return (
        <path
          d={`M ${outline.x} ${outline.y} H ${outline.x + outline.width} V ${outline.y + outline.height} H ${outline.x}`}
          className={`${className} diagram-open`}
        />
      );
    }
    return <rect {...outline} className={className} />;
  };
  const centroidX = cx + schemeResult.eccentricityX * scale;
  const centroidY = cy - schemeResult.eccentricityY * scale;

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-primary">02 / Расчётная схема</p>
          <h2 className="mt-2 text-xl font-semibold tracking-tight">Контуры и армирование</h2>
        </div>
        <div className="border border-border px-3 py-2 text-right">
          <span className="block text-[10px] uppercase tracking-wider text-muted-foreground">Периметр u</span>
          <span className="font-mono text-sm font-medium">{formatNumber(result.u, 1)} мм</span>
        </div>
      </div>

      {isPreview ? (
        <p className="mt-4 border-l-2 border-primary bg-[var(--primary-soft)] px-3 py-2 text-xs leading-5 text-foreground">
          Показана рекомендуемая схема армирования. До нажатия «Применить» в расчёте учитывается только бетон.
        </p>
      ) : null}

      <div className="diagram-scroll mt-3 overflow-x-auto">
        <svg
          viewBox={`0 0 720 ${svgHeight}`}
          className="diagram-svg h-auto w-full min-w-[640px]"
          role="img"
          aria-label={`Схема ${isPylonEnd ? "торца пилона с П-образным контуром" : isRectangular ? "прямоугольной колонны" : "круглой колонны"}, расчётных контуров${hasReinforcement ? " и равномерной поперечной арматуры с размерами" : ""}`}
        >
          <defs>
            <pattern id="measurement-grid" width="24" height="24" patternUnits="userSpaceOnUse">
              <path d="M 24 0 L 0 0 0 24" fill="none" stroke="var(--diagram-grid)" strokeWidth="0.7" />
              <circle cx="0" cy="0" r="1.2" fill="var(--diagram-grid-strong)" />
            </pattern>
            <pattern id="column-hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <line x1="0" y1="0" x2="0" y2="7" stroke="hsl(var(--primary))" strokeWidth="1" opacity="0.28" />
            </pattern>
          </defs>
          <rect x="0" y="0" width="720" height={svgHeight} fill="url(#measurement-grid)" />
          <line x1={cx} y1="24" x2={cx} y2={hasReinforcement ? 425 : 330} className="diagram-axis" />
          <line x1="32" y1={cy} x2="610" y2={cy} className="diagram-axis" />
          <text x="620" y={cy - 8} className="diagram-note">X</text>
          <text x={cx + 10} y="38" className="diagram-note">Y</text>

          {hasReinforcement ? (
            <>
              {shape(outerA, outerB, "diagram-outer", schemeResult.outer?.openings?.remaining)}
              {shape(zoneA, zoneB, "diagram-zone")}
            </>
          ) : null}

          {shape(result.contourA, result.contourB, "diagram-main", result.openings?.remaining)}

          {hasReinforcement ? (
            <g aria-label="Стержни поперечной арматуры">
              {rings.flatMap((ring, ringIndex) => ring.bars.map((bar, barIndex) => (
                <circle
                  key={`${ringIndex}-${barIndex}`}
                  cx={cx + bar.x * scale}
                  cy={cy + bar.y * scale}
                  r={bar.considered ? 2.8 : 2.35}
                  className={bar.considered ? "diagram-bar-considered" : "diagram-bar-excluded"}
                />
              )))}
            </g>
          ) : null}

          {hasReinforcement ? shape(effectiveA, effectiveB, "diagram-effective", effectiveOpenings?.remaining) : null}

          {isPylonEnd ? (
            <>
              <rect
                x={base.x - 62}
                y={base.y}
                width={62}
                height={base.height}
                fill="var(--primary-soft)"
                stroke="hsl(var(--primary))"
                strokeWidth="1"
                strokeDasharray="4 3"
                opacity="0.55"
              />
              <text x={base.x - 57} y={base.y - 7} className="diagram-note">ПИЛОН</text>
            </>
          ) : null}

          {isRectangular || isPylonEnd ? (
            <>
              <rect {...base} fill="var(--primary-soft)" stroke="hsl(var(--primary))" strokeWidth="2" />
              <rect {...base} fill="url(#column-hatch)" />
            </>
          ) : (
            <>
              <circle cx={cx} cy={cy} r={width(baseA) / 2} fill="var(--primary-soft)" stroke="hsl(var(--primary))" strokeWidth="2" />
              <circle cx={cx} cy={cy} r={width(baseA) / 2} fill="url(#column-hatch)" />
            </>
          )}
          <circle cx={cx} cy={cy} r="3.5" fill="hsl(var(--foreground))" />
          <path d={`M ${cx - 9} ${cy} h 18 M ${cx} ${cy - 9} v 18`} stroke="hsl(var(--background))" strokeWidth="1" />

          {Math.hypot(result.eccentricityX, result.eccentricityY) > 1e-6 ? (
            <g aria-label="Центр тяжести оставшегося расчётного контура">
              <line x1={centroidX} y1={centroidY - 13} x2={centroidX} y2={centroidY + 13} stroke="#347c98" strokeWidth="1.2" strokeDasharray="3 2" />
              <path d={`M ${centroidX} ${centroidY - 4} l 4 4 l -4 4 l -4 -4 Z`} fill="#347c98" />
              <text x={centroidX + 7} y={centroidY - 9} className="diagram-note">ЦТ</text>
            </g>
          ) : null}

          <VerticalDimension
            x={contour.x + contour.width + 13}
            y1={base.y}
            y2={contour.y}
            label={`h0/2 = ${formatNumber(result.h0 / 2, 0)}`}
          />

          <HorizontalDimension
            x1={base.x}
            x2={base.x + base.width}
            y={base.y + base.height + 19}
            label={isCircular ? `D = ${formatNumber(baseA, 0)}` : isPylonEnd ? `a = ${formatNumber(baseA, 0)}` : `${formatNumber(baseA, 0)} × ${formatNumber(baseB, 0)}`}
          />

          {isPylonEnd && result.eccentricityX > 0 && Math.abs(result.eccentricityY) < 1e-6 ? (
            <HorizontalDimension
              x1={cx}
              x2={centroidX}
              y={base.y + base.height + 48}
              extensionY={base.y + base.height + 24}
              label={`e = ${formatNumber(result.eccentricityX, 1)} мм`}
            />
          ) : null}

          {hasReinforcement && firstRingRect ? (
            <>
              <HorizontalDimension
                x1={firstRingRect.x}
                x2={base.x}
                y={outer.y + outer.height + 35}
                extensionY={cy}
                label={`Sone = ${formatNumber(schemeInput.firstRow, 0)} мм`}
              />
              {secondRingRect ? (
                <HorizontalDimension
                  x1={secondRingRect.x}
                  x2={firstRingRect.x}
                  y={outer.y + outer.height + 65}
                  extensionY={cy}
                  label={`sr = ${formatNumber(schemeInput.radialSpacing, 0)} мм`}
                />
              ) : null}
              <HorizontalDimension
                x1={zone.x}
                x2={base.x}
                y={outer.y + outer.height + 95}
                extensionY={cy}
                label={`Lз = ${formatNumber(schemeInput.zoneLength, 0)} мм ≥ 1,5h0`}
              />
              <HorizontalDimension
                x1={outer.x}
                x2={zone.x}
                y={outer.y + outer.height + 125}
                extensionY={cy}
                label={`h0/2 = ${formatNumber(result.h0 / 2, 0)} мм`}
              />
            </>
          ) : null}

          {hasReinforcement && topPair.length === 2 && firstRing ? (
            <HorizontalDimension
              x1={cx + topPair[0].x * scale}
              x2={cx + topPair[1].x * scale}
              y={cy + topPair[0].y * scale - 13}
              label={`sw = ${formatNumber(schemeInput.spacing, 0)}`}
            />
          ) : null}

          {hasReinforcement ? (
            <g className="diagram-callout">
              {calloutBar ? (
                <path d={`M ${cx + calloutBar.x * scale} ${cy + calloutBar.y * scale} L 565 72 H 585`} />
              ) : null}
              <text x="590" y="57">{schemeInput.steelClass} Ø{formatNumber(schemeInput.barDiameter, 0)} · {formatNumber(schemeInput.legs, 0)} вет.</text>
              <text x="590" y="75">Asw = {formatNumber(schemeResult.asw, 1)} мм²</text>
              <text x="590" y="93">sw = {formatNumber(schemeInput.spacing, 0)} мм</text>
              <text x="590" y="111">sr = {formatNumber(schemeInput.radialSpacing, 0)} мм</text>
              <text x="590" y="129">Sone = {formatNumber(schemeInput.firstRow, 0)} мм</text>
            </g>
          ) : null}

          <text x="24" y={svgHeight - 18} className="diagram-note">СХЕМА В ПЛАНЕ · РАЗМЕРЫ В ММ · ЕДИНЫЙ МАСШТАБ X/Y</text>
        </svg>
      </div>

      <div className="mt-2 flex flex-wrap gap-x-5 gap-y-2 border-t border-border pt-4 text-xs text-muted-foreground">
        <span className="flex items-center gap-2"><i className="h-2.5 w-2.5 bg-primary" />{isPylonEnd ? "Пилон / торцевая площадка" : "Колонна"}</span>
        <span className="flex items-center gap-2"><i className="h-2.5 w-2.5 border-2 border-foreground" />{isPylonEnd ? "П-образный контур · h0/2" : "Основной контур · h0/2"}</span>
        {Math.hypot(result.eccentricityX, result.eccentricityY) > 1e-6 ? <span className="flex items-center gap-2"><i className="h-2.5 w-2.5 rotate-45 bg-[#347c98]" />Центр тяжести контура</span> : null}
        {hasReinforcement ? (
          <>
            <span className="flex items-center gap-2"><i className="h-2.5 w-2.5 border border-dashed border-[#347c98]" />Учитываемые стержни · h0</span>
            <span className="flex items-center gap-2"><i className="h-2.5 w-2.5 border-2 border-[var(--success)]" />Граница армирования</span>
            <span className="flex items-center gap-2"><i className="h-2.5 w-2.5 border border-dashed border-[var(--success)]" />Внешний контур · +h0/2</span>
            <span className="flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-full bg-primary" />Учитываемый стержень</span>
            <span className="flex items-center gap-2"><i className="h-2.5 w-2.5 rounded-full border border-primary bg-card" />Не учитывается</span>
          </>
        ) : null}
      </div>
    </div>
  );
}
