import { describe, expect, it } from "vitest";
import {
  calculatePunching,
  calculationInputSchema,
  DEFAULT_CALCULATION_INPUT,
  type CalculationInput,
} from "./punching";
import { evaluateOpenings, type OpeningInput } from "./openings";
import { suggestPunchingReinforcement } from "./reinforcement-design";

function input(patch: Partial<CalculationInput> = {}): CalculationInput {
  return { ...DEFAULT_CALCULATION_INPUT, ...patch };
}

function opening(patch: Partial<OpeningInput> = {}): OpeningInput {
  return {
    id: "opening-1",
    shape: "circular",
    x: 600,
    y: 0,
    width: 100,
    height: 100,
    diameter: 100,
    ...patch,
  };
}

function geometryInput(source: CalculationInput, h0 = 190) {
  const isCircular = source.columnShape === "circular";
  const isPylon = source.columnShape === "pylonEnd";
  const baseA = isCircular ? source.columnD : source.columnA;
  const baseB = isCircular || isPylon ? baseA : source.columnB;
  return {
    columnShape: source.columnShape,
    slabThickness: source.slabThickness,
    baseA,
    baseB,
    contourA: baseA + h0,
    contourB: baseB + h0,
  };
}

describe("геометрия контура с отверстиями по приложению А4", () => {
  it("интегрирование полного контура совпадает с исходными формулами", () => {
    const rectangular = evaluateOpenings([], geometryInput(input()));
    expect(rectangular.properties.u).toBeCloseTo(2360, 9);
    expect(rectangular.properties.wbx).toBeCloseTo(464133.333333, 5);
    expect(rectangular.properties.wby).toBeCloseTo(464133.333333, 5);

    const circular = evaluateOpenings([], geometryInput(input({ columnShape: "circular" })));
    expect(circular.properties.u).toBeCloseTo(Math.PI * 590, 8);
    expect(circular.properties.wbx).toBeCloseTo(Math.PI * 590 ** 2 / 4, 6);

    const pylon = evaluateOpenings([], geometryInput(input({ columnShape: "pylonEnd" })));
    expect(pylon.properties.u).toBeCloseTo(3 * 590, 8);
    expect(pylon.properties.eccentricityX).toBeCloseTo(590 / 6, 8);
    expect(pylon.properties.wbx).toBeCloseTo(7 * 590 ** 2 / 6, 6);
    expect(pylon.properties.wby).toBeCloseTo(590 ** 2 / 2, 6);
  });

  it("не учитывает отверстие при расстоянии s ≥ 6h", () => {
    const source = input({ openings: [opening({ x: 2000 })] });
    const result = calculatePunching(source);
    const withoutOpening = calculatePunching(input());

    expect(result.openings?.items[0].distance).toBeCloseTo(1750, 8);
    expect(result.openings?.items[0].limit).toBe(1320);
    expect(result.openings?.items[0].considered).toBe(false);
    expect(result.openings?.removedLength).toBe(0);
    expect(result.u).toBeCloseTo(withoutOpening.u, 10);
    expect(result.wbx).toBeCloseTo(withoutOpening.wbx, 10);
    expect(result.utilization).toBeCloseTo(withoutOpening.utilization, 10);
  });

  it("вырезает правую сторону прямоугольного контура между касательными к кругу", () => {
    const result = calculatePunching(input({ openings: [opening()] }));
    const side = 590;
    const halfAngle = Math.asin(50 / 600);
    const removed = 2 * (side / 2) * Math.tan(halfAngle);

    expect(result.openings?.items[0].distance).toBeCloseTo(350, 8);
    expect(result.openings?.items[0].considered).toBe(true);
    expect(result.openings?.items[0].affectsContour).toBe(true);
    expect(result.removedLength).toBeCloseTo(removed, 8);
    expect(result.u0).toBeCloseTo(4 * side, 8);
    expect(result.u).toBeCloseTo(4 * side - removed, 8);
    expect(result.openings?.items[0].tangents).toHaveLength(2);
    expect(result.openings?.items[0].tangents.every((tangent) => tangent.contourPoint !== null)).toBe(true);
  });

  it("строит касательные через опорные вершины прямоугольного отверстия", () => {
    const result = calculatePunching(input({
      openings: [opening({ shape: "rectangular", width: 100, height: 100 })],
    }));
    const halfAngle = Math.atan2(50, 550);
    const removed = 2 * 295 * Math.tan(halfAngle);

    expect(result.removedLength).toBeCloseTo(removed, 8);
    expect(result.openings?.items[0].tangents.map((item) => item.point.x)).toEqual([550, 550]);
    expect(result.u).toBeCloseTo(2360 - removed, 8);
  });

  it("точно вычитает дугу круглого расчётного контура", () => {
    const result = calculatePunching(input({ columnShape: "circular", openings: [opening()] }));
    const radius = 295;
    const halfAngle = Math.asin(50 / 600);

    expect(result.removedLength).toBeCloseTo(2 * radius * halfAngle, 8);
    expect(result.u).toBeCloseTo(2 * Math.PI * radius - 2 * radius * halfAngle, 8);
  });

  it("не вычитает повторно общий сектор нескольких отверстий", () => {
    const one = calculatePunching(input({ openings: [opening()] }));
    const two = calculatePunching(input({
      openings: [opening(), opening({ id: "opening-2" })],
    }));

    expect(two.openings?.items).toHaveLength(2);
    expect(two.removedLength).toBeCloseTo(one.removedLength, 8);
    expect(two.u).toBeCloseTo(one.u, 8);
  });

  it("пересчитывает центр тяжести и оба дополнительных момента", () => {
    const source = input({ openings: [opening({ x: 600, y: 300 })] });
    const result = calculatePunching(source);

    expect(result.eccentricityX).not.toBeCloseTo(0, 6);
    expect(result.eccentricityY).not.toBeCloseTo(0, 6);
    expect(result.forceMomentX).toBeCloseTo(source.force * Math.abs(result.eccentricityY) / 1000, 8);
    expect(result.forceMomentY).toBeCloseTo(source.force * Math.abs(result.eccentricityX) / 1000, 8);
    expect(result.designMomentX).toBeCloseTo(source.momentX + result.forceMomentX, 8);
    expect(result.designMomentY).toBeCloseTo(source.momentY + result.forceMomentY, 8);
  });

  it("применяет те же касательные к внешнему контуру и сохраняет подбор арматуры", () => {
    const source = input({ force: 600, openings: [opening()] });
    const result = calculatePunching({ ...source, hasTransverse: true });
    expect(result.outer?.removedLength).toBeGreaterThan(0);
    expect(result.outer?.u).toBeLessThan(result.outer?.u0 ?? 0);

    const suggestion = suggestPunchingReinforcement(source);
    expect(suggestion).not.toBeNull();
    expect(suggestion?.result.pass).toBe(true);
    expect(suggestion?.result.openings?.removedLength).toBeGreaterThan(0);
  });

  it("блокирует отверстие, пересекающее грузовую площадку", () => {
    const result = calculatePunching(input({ openings: [opening({ x: 250 })] }));
    expect(result.isValid).toBe(false);
    expect(result.openings?.items[0].overlapsLoadArea).toBe(true);
    expect(result.issues.some((item) => item.code === "opening-opening-1-overlap")).toBe(true);
  });

  it("добавляет пустой список отверстий при чтении старых проектов", () => {
    const legacy: Record<string, unknown> = { ...DEFAULT_CALCULATION_INPUT };
    delete legacy.openings;
    const parsed = calculationInputSchema.parse(legacy);
    expect(parsed.openings).toEqual([]);
  });
});
