import { describe, expect, it } from "vitest";
import {
  calculatePunching,
  DEFAULT_CALCULATION_INPUT,
  forceFromTf,
  forceToTf,
  momentFromTfm,
  momentToTfm,
  qswToKgfPerMm,
  stressFromKgfCm2,
  stressToKgfCm2,
  type CalculationInput,
} from "./punching";
import { suggestPunchingReinforcement } from "./reinforcement-design";

function input(patch: Partial<CalculationInput> = {}): CalculationInput {
  return { ...DEFAULT_CALCULATION_INPUT, ...patch };
}

describe("пересчёт единиц измерения", () => {
  it("использует точные соотношения для тс, кгс/см² и кгс/мм", () => {
    expect(forceToTf(9.80665)).toBeCloseTo(1, 12);
    expect(forceFromTf(1)).toBeCloseTo(9.80665, 12);
    expect(momentToTfm(9.80665)).toBeCloseTo(1, 12);
    expect(momentFromTfm(1)).toBeCloseTo(9.80665, 12);
    expect(stressToKgfCm2(0.0980665)).toBeCloseTo(1, 12);
    expect(stressFromKgfCm2(1)).toBeCloseTo(0.0980665, 12);
    expect(qswToKgfPerMm(9.80665)).toBeCloseTo(1, 12);
    expect(Number(forceToTf(240).toFixed(3))).toBe(24.473);
  });

  it("сохраняет размерность числовых подстановок расчётной записки", () => {
    const result = calculatePunching(input({ hasTransverse: true }));
    expect(stressToKgfCm2(result.rbtDesign) * result.ab / 1e5).toBeCloseTo(forceToTf(result.fbUlt), 12);
    expect(stressToKgfCm2(result.rbtDesign) * result.wbx * result.h0 / 1e8).toBeCloseTo(momentToTfm(result.mbxUlt), 12);
    expect(stressToKgfCm2(result.rsw) * result.asw / (100 * input().spacing)).toBeCloseTo(qswToKgfPerMm(result.qsw), 12);
  });

  it("не меняет результат расчёта после обратного пересчёта исходных данных", () => {
    const converted = input({
      force: forceFromTf(forceToTf(DEFAULT_CALCULATION_INPUT.force)),
      momentX: momentFromTfm(momentToTfm(DEFAULT_CALCULATION_INPUT.momentX)),
      momentY: momentFromTfm(momentToTfm(DEFAULT_CALCULATION_INPUT.momentY)),
      rbt: stressFromKgfCm2(stressToKgfCm2(DEFAULT_CALCULATION_INPUT.rbt)),
    });
    const actual = calculatePunching(converted);
    const expected = calculatePunching(input());
    expect(actual.fbUlt).toBeCloseTo(expected.fbUlt, 12);
    expect(actual.mbxUlt).toBeCloseTo(expected.mbxUlt, 12);
    expect(actual.interaction).toBeCloseTo(expected.interaction, 12);
    expect(actual.utilization).toBeCloseTo(expected.utilization, 12);
    expect(actual.pass).toBe(expected.pass);
  });
});

describe("calculatePunching", () => {
  it("вычисляет замкнутый прямоугольный контур и совместное условие", () => {
    const result = calculatePunching(input());
    expect(result.h0).toBe(190);
    expect(result.u).toBeCloseTo(2360, 8);
    expect(result.ab).toBeCloseTo(448400, 8);
    expect(result.wbx).toBeCloseTo(464133.3333, 4);
    expect(result.fbUlt).toBeCloseTo(470.82, 6);
    expect(result.mbxUlt).toBeCloseTo(92.5946, 6);
    expect(result.forceRatio).toBeCloseTo(240 / 470.82, 8);
    expect(result.interaction).toBeCloseTo(0.6825452, 7);
    expect(result.pass).toBe(true);
    expect(result.isValid).toBe(true);
  });

  it("вычисляет момент сопротивления квадратного контура", () => {
    const result = calculatePunching(input({ h0x: 200, h0y: 200 }));
    expect(result.wbx).toBeCloseTo(480000, 8);
    expect(result.wby).toBeCloseTo(480000, 8);
  });

  it("вычисляет круглый контур по формуле п. 8.1.51", () => {
    const result = calculatePunching(input({ columnShape: "circular", columnD: 400, h0x: 200, h0y: 200 }));
    expect(result.u).toBeCloseTo(Math.PI * 600, 8);
    expect(result.wbx).toBeCloseTo(Math.PI * 600 ** 2 / 4, 8);
    expect(result.wby).toBeCloseTo(result.wbx, 10);
  });

  it("ограничивает вклад арматуры значением Fb,ult и проверяет внешний контур", () => {
    const result = calculatePunching(input({ hasTransverse: true }));
    expect(result.reinforcementEffective).toBe(true);
    expect(result.fswRaw).toBeGreaterThan(result.fbUlt);
    expect(result.fswUlt).toBeCloseTo(result.fbUlt, 8);
    expect(result.fUlt).toBeCloseTo(2 * result.fbUlt, 8);
    expect(result.outer?.u).toBeCloseTo(4760, 8);
    expect(result.outer?.fbUlt).toBeCloseTo(949.62, 6);
  });

  it("не учитывает арматуру при Fsw,ult < 0,25Fb,ult", () => {
    const result = calculatePunching(input({
      hasTransverse: true,
      barDiameter: 6,
      legs: 1,
      spacing: 140,
    }));
    expect(result.fswRaw).toBeLessThan(0.25 * result.fbUlt);
    expect(result.reinforcementIgnored).toBe(true);
    expect(result.fswUlt).toBe(0);
    expect(result.fUlt).toBeCloseTo(result.fbUlt, 8);
  });

  it("отдельно контролирует ограничение доли моментов", () => {
    const result = calculatePunching(input({ force: 100, momentX: 100, momentY: 0 }));
    expect(result.momentSum).toBeGreaterThan(result.momentLimit);
    expect(result.pass).toBe(false);
    expect(result.issues.some((item) => item.code === "moment-limit")).toBe(true);
  });

  it("блокирует некорректную ширину зоны армирования", () => {
    const result = calculatePunching(input({ hasTransverse: true, zoneLength: 200 }));
    expect(result.isValid).toBe(false);
    expect(result.pass).toBe(false);
    expect(result.issues.some((item) => item.code === "zone-length")).toBe(true);
  });
});


describe("контуры и подбор армирования по пособию", () => {
  it("учитывает силу и оба момента на внешнем контуре", () => {
    const result = calculatePunching(input({ hasTransverse: true }));
    expect(result.outer).not.toBeNull();
    expect(result.outer?.momentXRatio).toBeGreaterThan(0);
    expect(result.outer?.momentYRatio).toBeGreaterThan(0);
    expect(result.outer?.ratio).toBeCloseTo(
      (result.outer?.forceRatio ?? 0) + (result.outer?.momentXRatio ?? 0) + (result.outer?.momentYRatio ?? 0),
      12,
    );
    expect(
      stressToKgfCm2(result.rbtDesign) * (result.outer?.u ?? 0) * result.h0 / 1e5,
    ).toBeCloseTo(forceToTf(result.outer?.fbUlt ?? 0), 12);
  });

  it("не предлагает арматуру, если бетон сам обеспечивает прочность", () => {
    expect(suggestPunchingReinforcement(input())).toBeNull();
  });

  it("подбирает размеры схемы и повторно проходит все проверки", () => {
    const source = input({ force: 600 });
    const concrete = calculatePunching(source);
    expect(concrete.pass).toBe(false);

    const suggestion = suggestPunchingReinforcement(source);
    expect(suggestion).not.toBeNull();
    if (!suggestion) return;

    expect(suggestion.input.hasTransverse).toBe(true);
    expect(suggestion.result.pass).toBe(true);
    expect(suggestion.result.isValid).toBe(true);
    expect(suggestion.input.firstRow).toBeGreaterThanOrEqual(concrete.h0 / 3);
    expect(suggestion.input.firstRow).toBeLessThanOrEqual(concrete.h0 / 2);
    expect(suggestion.input.radialSpacing).toBeLessThanOrEqual(concrete.h0 / 3);
    expect(suggestion.input.spacing).toBeLessThanOrEqual(Math.min(concrete.contourA, concrete.contourB) / 4);
    expect(suggestion.input.zoneLength).toBeGreaterThanOrEqual(1.5 * concrete.h0);
    expect(suggestion.result.reinforcementEffective).toBe(true);
  });

  it("подбирает схему и для круглой внутренней колонны", () => {
    const suggestion = suggestPunchingReinforcement(input({ columnShape: "circular", force: 600 }));
    expect(suggestion).not.toBeNull();
    expect(suggestion?.result.pass).toBe(true);
  });

  it("не выдаёт заведомо непригодную схему при очень большой силе", () => {
    expect(suggestPunchingReinforcement(input({ force: 5000 }))).toBeNull();
  });
});


describe("торец пилона по приложению А5 пособия", () => {
  it("вычисляет П-образный контур квадратного торца и его центр тяжести", () => {
    const result = calculatePunching(input({ columnShape: "pylonEnd" }));
    const side = 400 + result.h0;

    expect(result.u).toBeCloseTo(3 * side, 10);
    expect(result.contourA).toBeCloseTo(side, 10);
    expect(result.contourB).toBeCloseTo(side, 10);
    expect(result.eccentricity).toBeCloseTo(side / 6, 10);
    expect(result.wbx).toBeCloseTo(7 * side ** 2 / 6, 8);
    expect(result.wby).toBeCloseTo(side ** 2 / 2, 8);
    expect(result.ab).toBeCloseTo(3 * side * result.h0, 8);
  });

  it("не использует длину пилона: контур зависит только от его толщины и h0", () => {
    const source = input({ columnShape: "pylonEnd", columnA: 250, columnB: 300 });
    const result = calculatePunching(source);
    const changedLegacyLength = calculatePunching({ ...source, columnB: 2000 });
    const side = 250 + result.h0;

    expect(result.contourA).toBeCloseTo(side, 10);
    expect(result.contourB).toBeCloseTo(side, 10);
    expect(result.u).toBeCloseTo(3 * side, 10);
    expect(result.eccentricity).toBeCloseTo(side / 6, 10);
    expect(result.wbx).toBeCloseTo(7 * side ** 2 / 6, 8);
    expect(result.wby).toBeCloseTo(side ** 2 / 2, 8);
    expect(changedLegacyLength).toEqual(result);
  });

  it("консервативно добавляет момент от эксцентриситета силы к My", () => {
    const source = input({ columnShape: "pylonEnd" });
    const result = calculatePunching(source);
    expect(result.forceMoment).toBeCloseTo(source.force * result.eccentricity / 1000, 10);
    expect(result.designMomentX).toBeCloseTo(source.momentX, 10);
    expect(result.designMomentY).toBeCloseTo(source.momentY + result.forceMoment, 10);
    expect(result.momentYRatio).toBeCloseTo(result.designMomentY / result.myUlt, 10);
    expect(result.limitMomentSum).toBeCloseTo(
      Math.abs(source.momentX) / result.mxUlt + Math.abs(source.momentY) / result.myUlt,
      10,
    );
    expect(result.limitMomentSum).toBeLessThan(result.momentSum);
  });

  it("повторяет П-образную геометрию и эксцентриситет на внешнем контуре", () => {
    const source = input({ columnShape: "pylonEnd", hasTransverse: true });
    const result = calculatePunching(source);
    const side = 400 + 2 * source.zoneLength + result.h0;

    expect(result.outer?.u).toBeCloseTo(3 * side, 10);
    expect(result.outer?.eccentricity).toBeCloseTo(side / 6, 10);
    expect(result.outer?.forceMoment).toBeCloseTo(source.force * side / 6 / 1000, 10);
    expect(result.outer?.ratio).toBeCloseTo(
      (result.outer?.forceRatio ?? 0) + (result.outer?.momentXRatio ?? 0) + (result.outer?.momentYRatio ?? 0),
      12,
    );
  });

  it("подбирает равномерную арматуру по трём сторонам торца", () => {
    const suggestion = suggestPunchingReinforcement(input({ columnShape: "pylonEnd", force: 250 }));
    expect(suggestion).not.toBeNull();
    expect(suggestion?.input.columnShape).toBe("pylonEnd");
    expect(suggestion?.result.pass).toBe(true);
    expect(suggestion?.result.isValid).toBe(true);
  });
});
