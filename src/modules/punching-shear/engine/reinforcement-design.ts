import {
  calculatePunching,
  STEEL_CLASSES,
  type CalculationInput,
  type CalculationResult,
} from "./punching";

export interface ReinforcementSuggestion {
  input: CalculationInput;
  result: CalculationResult;
  concreteResult: CalculationResult;
}

const DIAMETERS = [8, 10, 12, 14, 16];
const LEG_COUNTS = [2, 3, 4, 6];
const SPACINGS = [150, 140, 120, 100, 90, 80, 70, 60, 50];

/**
 * Предварительный подбор равномерной вертикальной арматуры.
 * Возвращает наименее интенсивную из проверенных стандартных схем, которая
 * проходит основной и внешний контуры. Это не заменяет конструирование узла.
 */
export function suggestPunchingReinforcement(
  source: CalculationInput,
): ReinforcementSuggestion | null {
  if (source.hasTransverse) return null;

  const concreteInput = { ...source, hasTransverse: false };
  const concreteResult = calculatePunching(concreteInput);
  if (!concreteResult.isValid || concreteResult.pass) return null;

  const h0 = concreteResult.h0;
  const maxSpacing = Math.min(concreteResult.contourA, concreteResult.contourB) / 4;
  const maxRadialSpacing = Math.min(h0 / 3, 300);
  if (!(h0 > 0) || !(maxSpacing > 0) || !(maxRadialSpacing > 0)) return null;

  const steelClass = STEEL_CLASSES.some((item) => item.id === source.steelClass)
    ? source.steelClass
    : "A500";
  const firstRow = Math.min(h0 / 2, Math.max(h0 / 3, Math.round(h0 * 0.4)));
  const radialSpacing = Math.max(
    1,
    Math.floor(Math.min(maxRadialSpacing, Math.max(source.radialSpacing, 1))),
  );
  const minimumZone = Math.ceil(1.5 * h0 / 10) * 10;
  const maximumZone = Math.max(minimumZone, Math.ceil(3 * h0 / 10) * 10);

  const candidates = DIAMETERS.flatMap((barDiameter) =>
    LEG_COUNTS.flatMap((legs) =>
      SPACINGS.filter((spacing) => spacing <= maxSpacing + 1e-9).map((spacing) => ({
        barDiameter,
        legs,
        spacing,
        intensity: legs * barDiameter ** 2 / spacing,
      })),
    ),
  ).sort((a, b) => a.intensity - b.intensity || a.barDiameter - b.barDiameter || b.spacing - a.spacing);

  for (const candidate of candidates) {
    for (let zoneLength = minimumZone; zoneLength <= maximumZone + 1e-9; zoneLength += 10) {
      const input: CalculationInput = {
        ...source,
        hasTransverse: true,
        steelClass,
        barDiameter: candidate.barDiameter,
        legs: candidate.legs,
        spacing: candidate.spacing,
        radialSpacing,
        firstRow,
        zoneLength,
      };
      const result = calculatePunching(input);

      // Увеличение зоны влияет только на внешний контур. Если основной контур
      // не прошёл, нет смысла проверять более широкие зоны для этой схемы.
      const mainContourFails = result.interaction > 1 + 1e-9 || result.limitMomentSum > result.momentLimit + 1e-9;
      if (mainContourFails || !result.reinforcementEffective) break;
      if (result.isValid && result.pass) return { input, result, concreteResult };
    }
  }

  return null;
}
