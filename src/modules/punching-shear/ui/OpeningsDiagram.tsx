import type { CalculationInput, CalculationResult, OpeningInput } from "../engine/punching";
import type { Point } from "../engine/openings";
import { formatNumber } from "./format";
import { contourToSvgPath } from "./diagram-geometry";

interface OpeningsDiagramProps {
  input: CalculationInput;
  result: CalculationResult;
}

function openingSize(opening: OpeningInput) {
  return opening.shape === "circular"
    ? `Ø${formatNumber(opening.diameter, 0)}`
    : `${formatNumber(opening.width, 0)} × ${formatNumber(opening.height, 0)}`;
}

function openingPoints(opening: OpeningInput): Point[] {
  if (opening.shape === "circular") {
    return [
      { x: opening.x - opening.diameter / 2, y: opening.y - opening.diameter / 2 },
      { x: opening.x + opening.diameter / 2, y: opening.y + opening.diameter / 2 },
    ];
  }
  return [
    { x: opening.x - opening.width / 2, y: opening.y - opening.height / 2 },
    { x: opening.x + opening.width / 2, y: opening.y + opening.height / 2 },
  ];
}

export function OpeningsDiagram({ input, result }: OpeningsDiagramProps) {
  const geometry = result.openings;
  if (input.openings.length === 0) return null;

  if (!geometry) {
    return (
      <div>
        <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-primary">02.1 / Отверстия</p>
        <h2 className="mt-2 text-xl font-semibold">Схема будет доступна после исправления геометрии</h2>
      </div>
    );
  }

  const isCircular = input.columnShape === "circular";
  const isPylonEnd = input.columnShape === "pylonEnd";
  const baseA = isCircular ? input.columnD : input.columnA;
  const baseB = isCircular || isPylonEnd ? baseA : input.columnB;
  const holePoints = input.openings.flatMap(openingPoints).filter((point) => Number.isFinite(point.x) && Number.isFinite(point.y));
  const allPoints = [
    { x: 0, y: 0 },
    { x: -result.contourA / 2, y: -result.contourB / 2 },
    { x: result.contourA / 2, y: result.contourB / 2 },
    ...holePoints,
  ];
  const minX = Math.min(...allPoints.map((point) => point.x));
  const maxX = Math.max(...allPoints.map((point) => point.x));
  const minY = Math.min(...allPoints.map((point) => point.y));
  const maxY = Math.max(...allPoints.map((point) => point.y));
  const middleX = (minX + maxX) / 2;
  const middleY = (minY + maxY) / 2;
  const scale = Math.min(
    500 / Math.max(maxX - minX + 140, 1),
    315 / Math.max(maxY - minY + 140, 1),
    1.5,
  );
  const toScreen = (point: Point): Point => ({
    x: 295 + (point.x - middleX) * scale,
    y: 230 - (point.y - middleY) * scale,
  });
  const origin = toScreen({ x: 0, y: 0 });
  const consideredCount = geometry.items.filter((item) => item.considered).length;
  const affectingCount = geometry.items.filter((item) => item.affectsContour).length;
  const sectionCenter = toScreen({ x: 0, y: 0 });
  const sectionWidth = baseA * scale;
  const sectionHeight = baseB * scale;
  const sectionRect = {
    x: sectionCenter.x - sectionWidth / 2,
    y: sectionCenter.y - sectionHeight / 2,
    width: sectionWidth,
    height: sectionHeight,
  };

  return (
    <div>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-primary">02.1 / Приложение А4</p>
          <h2 className="mt-2 text-xl font-semibold tracking-tight">Отверстия и вырезание контура</h2>
        </div>
        <div className="border border-border px-3 py-2 text-right">
          <span className="block text-[10px] uppercase tracking-wider text-muted-foreground">Условие учёта</span>
          <span className="font-mono text-sm font-medium">s &lt; 6h = {formatNumber(6 * input.slabThickness, 0)} мм</span>
        </div>
      </div>

      <p className="mt-4 border-l-2 border-primary bg-[var(--primary-soft)] px-3 py-2 text-xs leading-5 text-foreground">
        {affectingCount > 0
          ? `Учитываются отверстия: ${consideredCount}. Исключённая часть основного контура Δu = ${formatNumber(result.removedLength, 1)} мм; расчётный периметр u = ${formatNumber(result.u, 1)} мм.`
          : consideredCount > 0
            ? "Условие s < 6h выполнено, но секторы касательных не пересекают доступные участки этого контура. Периметр не изменился."
            : "Все отверстия расположены на расстоянии s ≥ 6h. Они показаны на схеме, но в расчёте не учитываются и контур не изменяют."}
      </p>

      <div className="diagram-scroll mt-3 overflow-x-auto">
        <svg
          viewBox="0 0 760 470"
          className="diagram-svg h-auto w-full min-w-[680px]"
          role="img"
          aria-label="Сечение, отверстия, касательные из центра площадки и части расчётного контура, исключаемые между касательными"
        >
          <defs>
            <pattern id="opening-grid" width="24" height="24" patternUnits="userSpaceOnUse">
              <path d="M 24 0 L 0 0 0 24" fill="none" stroke="var(--diagram-grid)" strokeWidth="0.7" />
              <circle cx="0" cy="0" r="1.2" fill="var(--diagram-grid-strong)" />
            </pattern>
            <pattern id="opening-section-hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <line x1="0" y1="0" x2="0" y2="7" stroke="hsl(var(--primary))" strokeWidth="1" opacity="0.28" />
            </pattern>
            <pattern id="opening-hatch" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(-45)">
              <line x1="0" y1="0" x2="0" y2="6" stroke="var(--danger)" strokeWidth="1" opacity="0.35" />
            </pattern>
          </defs>
          <rect x="0" y="0" width="760" height="470" fill="url(#opening-grid)" />

          <line x1={origin.x} y1="24" x2={origin.x} y2="420" className="diagram-axis" />
          <line x1="24" y1={origin.y} x2="555" y2={origin.y} className="diagram-axis" />
          <text x="560" y={origin.y - 8} className="diagram-note">X</text>
          <text x={origin.x + 9} y="36" className="diagram-note">Y</text>
          <circle cx={origin.x} cy={origin.y} r="3.5" fill="hsl(var(--foreground))" />
          <text x={origin.x + 8} y={origin.y + 16} className="diagram-note">ЦТ СЕЧЕНИЯ · (0; 0)</text>

          <path d={contourToSvgPath(geometry.base, toScreen)} className="diagram-opening-base" />
          <path d={contourToSvgPath(geometry.remaining, toScreen)} className="diagram-main diagram-open" />
          {geometry.excluded.map((item, index) => (
            <path key={index} d={contourToSvgPath([item.element], toScreen)} className="diagram-opening-excluded" />
          ))}

          {isPylonEnd ? (
            <rect
              x={sectionRect.x - 50}
              y={sectionRect.y}
              width="50"
              height={sectionRect.height}
              fill="var(--primary-soft)"
              stroke="hsl(var(--primary))"
              strokeDasharray="4 3"
              opacity="0.55"
            />
          ) : null}
          {isCircular ? (
            <>
              <circle cx={sectionCenter.x} cy={sectionCenter.y} r={sectionWidth / 2} fill="var(--primary-soft)" stroke="hsl(var(--primary))" strokeWidth="2" />
              <circle cx={sectionCenter.x} cy={sectionCenter.y} r={sectionWidth / 2} fill="url(#opening-section-hatch)" />
            </>
          ) : (
            <>
              <rect {...sectionRect} fill="var(--primary-soft)" stroke="hsl(var(--primary))" strokeWidth="2" />
              <rect {...sectionRect} fill="url(#opening-section-hatch)" />
            </>
          )}
          <text x={sectionRect.x + 5} y={sectionRect.y + 15} className="diagram-note">
            {isPylonEnd ? "ПИЛОН" : "СЕЧЕНИЕ"}
          </text>

          {geometry.items.map((evaluation, openingIndex) => {
            const opening = input.openings[openingIndex];
            if (!opening || !evaluation.considered) return null;
            return evaluation.tangents.map((tangent, tangentIndex) => {
              const end = toScreen(tangent.contourPoint ?? tangent.point);
              const touch = toScreen(tangent.point);
              return (
                <g key={`${opening.id}-${tangentIndex}`}>
                  <line x1={origin.x} y1={origin.y} x2={end.x} y2={end.y} className="diagram-tangent" />
                  <circle cx={touch.x} cy={touch.y} r="2.6" fill="var(--danger)" />
                  {tangent.contourPoint ? <circle cx={end.x} cy={end.y} r="3" fill="hsl(var(--card))" stroke="var(--danger)" strokeWidth="1.5" /> : null}
                </g>
              );
            });
          })}

          {input.openings.map((opening, index) => {
            const evaluation = geometry.items[index];
            const center = toScreen(opening);
            const considered = evaluation?.considered ?? false;
            const stroke = considered ? "var(--danger)" : "hsl(var(--muted-foreground))";
            return (
              <g key={opening.id} aria-label={`Отверстие ${index + 1}`}>
                <line x1={center.x} y1={center.y} x2={center.x} y2={origin.y} className="diagram-opening-coordinate" />
                <line x1={center.x} y1={center.y} x2={origin.x} y2={center.y} className="diagram-opening-coordinate" />
                {opening.shape === "circular" ? (
                  <circle cx={center.x} cy={center.y} r={opening.diameter * scale / 2} fill={considered ? "url(#opening-hatch)" : "hsl(var(--muted) / 0.65)"} stroke={stroke} strokeWidth="1.8" />
                ) : (
                  <rect
                    x={center.x - opening.width * scale / 2}
                    y={center.y - opening.height * scale / 2}
                    width={opening.width * scale}
                    height={opening.height * scale}
                    fill={considered ? "url(#opening-hatch)" : "hsl(var(--muted) / 0.65)"}
                    stroke={stroke}
                    strokeWidth="1.8"
                  />
                )}
                <circle cx={center.x} cy={center.y} r="2.5" fill={stroke} />
                <text x={center.x + 7} y={center.y - 7} className="diagram-opening-label">О{index + 1}</text>
                <text x={center.x + 7} y={center.y + 16} className="diagram-note">({formatNumber(opening.x, 0)}; {formatNumber(opening.y, 0)})</text>
              </g>
            );
          })}

          {(Math.abs(result.eccentricityX) > 1e-6 || Math.abs(result.eccentricityY) > 1e-6) ? (
            (() => {
              const centroid = toScreen({ x: result.eccentricityX, y: result.eccentricityY });
              return (
                <g aria-label="Центр тяжести оставшегося расчётного контура">
                  <path d={`M ${centroid.x} ${centroid.y - 5} l 5 5 l -5 5 l -5 -5 Z`} fill="#347c98" />
                  <text x={centroid.x + 8} y={centroid.y - 8} className="diagram-note">ЦТ КОНТУРА</text>
                </g>
              );
            })()
          ) : null}

          <g className="diagram-callout">
            <text x="580" y="55">ИСХОДНЫЙ КОНТУР</text>
            <text x="580" y="73">u0 = {formatNumber(result.u0, 1)} мм</text>
            <text x="580" y="103">ИСКЛЮЧЕНО</text>
            <text x="580" y="121">Δu = {formatNumber(result.removedLength, 1)} мм</text>
            <text x="580" y="151">ОСТАВШИЙСЯ</text>
            <text x="580" y="169">u = {formatNumber(result.u, 1)} мм</text>
            <text x="580" y="205">ЦТ КОНТУРА</text>
            <text x="580" y="223">xc = {formatNumber(result.eccentricityX, 1)} мм</text>
            <text x="580" y="241">yc = {formatNumber(result.eccentricityY, 1)} мм</text>
            <text x="580" y="281">h0/2 = {formatNumber(result.h0 / 2, 1)} мм</text>
            <text x="580" y="299">6h = {formatNumber(6 * input.slabThickness, 0)} мм</text>
          </g>
          <text x="24" y="450" className="diagram-note">КАСАТЕЛЬНЫЕ — ИЗ ЦЕНТРА СЕЧЕНИЯ · КРАСНЫЙ — НЕ УЧИТЫВАЕТСЯ · РАЗМЕРЫ В ММ</text>
        </svg>
      </div>

      <div className="mt-3 overflow-x-auto border border-border">
        <table className="w-full min-w-[680px] border-collapse text-xs">
          <thead className="bg-muted text-left text-muted-foreground">
            <tr>
              <th className="px-3 py-2 font-medium">Отверстие</th>
              <th className="px-3 py-2 font-medium">Размер, мм</th>
              <th className="px-3 py-2 font-medium">X₀ / Y₀, мм</th>
              <th className="px-3 py-2 font-medium">s, мм</th>
              <th className="px-3 py-2 font-medium">Решение по А4</th>
            </tr>
          </thead>
          <tbody>
            {input.openings.map((opening, index) => {
              const evaluation = geometry.items[index];
              return (
                <tr key={opening.id} className="border-t border-border">
                  <td className="px-3 py-2 font-medium">О{index + 1}</td>
                  <td className="px-3 py-2 font-mono">{openingSize(opening)}</td>
                  <td className="px-3 py-2 font-mono">{formatNumber(opening.x, 0)} / {formatNumber(opening.y, 0)}</td>
                  <td className="px-3 py-2 font-mono">{formatNumber(evaluation?.distance ?? 0, 1)}</td>
                  <td className="px-3 py-2">
                    {!evaluation?.isDimensionValid
                      ? "Ошибка размеров"
                      : evaluation.overlapsLoadArea
                        ? "Пересекает площадку"
                        : evaluation.considered
                          ? evaluation.affectsContour ? "Учитывается; контур сокращён" : "s < 6h; пересечения с контуром нет"
                          : "Не учитывается: s ≥ 6h"}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-xs text-muted-foreground">
        <span className="flex items-center gap-2"><i className="h-0 w-5 border-t-2 border-dashed border-muted-foreground" />Исходный контур</span>
        <span className="flex items-center gap-2"><i className="h-0 w-5 border-t-2 border-foreground" />Учитываемый участок</span>
        <span className="flex items-center gap-2"><i className="h-0 w-5 border-t-4 border-[var(--danger)]" />Исключаемый участок</span>
        <span className="flex items-center gap-2"><i className="h-0 w-5 border-t border-dashed border-[var(--danger)]" />Касательные</span>
      </div>
    </div>
  );
}
