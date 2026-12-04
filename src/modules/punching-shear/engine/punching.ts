import { z } from "zod";
import {
  evaluateOpenings,
  openingSchema,
  type ContourSectionProperties,
  type OpeningsGeometry,
} from "./openings";

export { openingSchema } from "./openings";
export type { OpeningInput } from "./openings";

const KN_PER_TF = 9.80665;
const MPA_PER_KGF_CM2 = KN_PER_TF / 100;

/** В расчётном модуле сохраняются кН, кН·м и МПа; эти функции используются для интерфейса. */
export const forceToTf = (value: number) => value / KN_PER_TF;
export const forceFromTf = (value: number) => value * KN_PER_TF;
export const momentToTfm = (value: number) => value / KN_PER_TF;
export const momentFromTfm = (value: number) => value * KN_PER_TF;
export const stressToKgfCm2 = (value: number) => value / MPA_PER_KGF_CM2;
export const stressFromKgfCm2 = (value: number) => value * MPA_PER_KGF_CM2;
export const qswToKgfPerMm = (value: number) => value / KN_PER_TF;

export const CONCRETE_CLASSES = [
  { id: "B12.5", rbt: 0.66 },
  { id: "B15", rbt: 0.75 },
  { id: "B20", rbt: 0.9 },
  { id: "B22.5", rbt: 0.97 },
  { id: "B25", rbt: 1.05 },
  { id: "B27.5", rbt: 1.12 },
  { id: "B30", rbt: 1.2 },
  { id: "B35", rbt: 1.3 },
  { id: "B40", rbt: 1.4 },
  { id: "B45", rbt: 1.5 },
  { id: "B50", rbt: 1.6 },
  { id: "B55", rbt: 1.7 },
  { id: "B60", rbt: 1.8 },
] as const;

export const STEEL_CLASSES = [
  { id: "A240", rsw: 170 },
  { id: "A400", rsw: 280 },
  { id: "A500", rsw: 300 },
  { id: "B500", rsw: 300 },
] as const;

export const calculationInputSchema = z.object({
  columnShape: z.enum(["rectangular", "circular", "pylonEnd"]),
  slabThickness: z.number().finite(),
  h0x: z.number().finite(),
  h0y: z.number().finite(),
  columnA: z.number().finite(),
  columnB: z.number().finite(),
  columnD: z.number().finite(),
  concreteClass: z.string().min(1).max(20),
  rbt: z.number().finite(),
  gammaB: z.number().finite(),
  force: z.number().finite(),
  momentX: z.number().finite(),
  momentY: z.number().finite(),
  hasTransverse: z.boolean(),
  steelClass: z.string().min(1).max(20),
  barDiameter: z.number().finite(),
  legs: z.number().finite(),
  spacing: z.number().finite(),
  radialSpacing: z.number().finite(),
  firstRow: z.number().finite(),
  zoneLength: z.number().finite(),
  openings: z.array(openingSchema).max(8).default([]),
});

export type CalculationInput = z.infer<typeof calculationInputSchema>;

export type IssueSeverity = "error" | "warning" | "info";

export interface CalculationIssue {
  code: string;
  severity: IssueSeverity;
  title: string;
  detail: string;
  clause?: string;
}

export interface OuterContourResult {
  u: number;
  u0: number;
  removedLength: number;
  fbUlt: number;
  mbxUlt: number;
  mbyUlt: number;
  eccentricity: number;
  eccentricityX: number;
  eccentricityY: number;
  forceMoment: number;
  forceMomentX: number;
  forceMomentY: number;
  designMomentX: number;
  designMomentY: number;
  forceRatio: number;
  momentXRatio: number;
  momentYRatio: number;
  ratio: number;
  pass: boolean;
  openings: OpeningsGeometry | null;
}

export interface CalculationResult {
  isValid: boolean;
  pass: boolean;
  h0: number;
  rbtDesign: number;
  rsw: number;
  u: number;
  u0: number;
  removedLength: number;
  ab: number;
  contourA: number;
  contourB: number;
  wbx: number;
  wby: number;
  ibx: number;
  iby: number;
  fbUlt: number;
  mbxUlt: number;
  mbyUlt: number;
  asw: number;
  qsw: number;
  fswRaw: number;
  fswUlt: number;
  fUlt: number;
  mswxRaw: number;
  mswyRaw: number;
  mswxUlt: number;
  mswyUlt: number;
  mxUlt: number;
  myUlt: number;
  forceRatio: number;
  momentXRatio: number;
  momentYRatio: number;
  eccentricity: number;
  eccentricityX: number;
  eccentricityY: number;
  forceMoment: number;
  forceMomentX: number;
  forceMomentY: number;
  designMomentX: number;
  designMomentY: number;
  momentSum: number;
  limitMomentSum: number;
  momentLimit: number;
  momentCriterion: number;
  interaction: number;
  utilization: number;
  reinforcementEffective: boolean;
  reinforcementIgnored: boolean;
  openings: OpeningsGeometry | null;
  outer: OuterContourResult | null;
  issues: CalculationIssue[];
}

export const DEFAULT_CALCULATION_INPUT: CalculationInput = {
  columnShape: "rectangular",
  slabThickness: 220,
  h0x: 185,
  h0y: 195,
  columnA: 400,
  columnB: 400,
  columnD: 400,
  concreteClass: "B25",
  rbt: 1.05,
  gammaB: 1,
  force: 240,
  momentX: 10,
  momentY: 6,
  hasTransverse: false,
  steelClass: "A500",
  barDiameter: 8,
  legs: 4,
  spacing: 100,
  radialSpacing: 60,
  firstRow: 80,
  zoneLength: 300,
  openings: [],
};

function issue(
  code: string,
  severity: IssueSeverity,
  title: string,
  detail: string,
  clause?: string,
): CalculationIssue {
  return { code, severity, title, detail, clause };
}

function finiteRatio(value: number): number {
  if (!Number.isFinite(value)) return 999;
  return Math.max(0, value);
}

interface ContourProperties extends ContourSectionProperties {
  eccentricity: number;
}

/** Геометрия тонкого контура с единичной условной толщиной участков. */
function contourProperties(shape: CalculationInput["columnShape"], lx: number, ly: number): ContourProperties {
  if (shape === "circular") {
    const w = Math.PI * lx ** 2 / 4;
    return {
      u: Math.PI * lx,
      wbx: w,
      wby: w,
      ibx: Math.PI * lx ** 3 / 8,
      iby: Math.PI * lx ** 3 / 8,
      eccentricity: 0,
      eccentricityX: 0,
      eccentricityY: 0,
    };
  }

  if (shape === "pylonEnd") {
    // Рис. 4.9: все три участка равны L = a + h0. Длина пилона не входит
    // в геометрию; параметр a — толщина пилона.
    const u = 3 * lx;
    return {
      u,
      wbx: 7 * lx ** 2 / 6,
      wby: lx ** 2 / 2,
      ibx: 7 * lx ** 3 / 12,
      iby: lx ** 3 / 3,
      eccentricity: lx / 6,
      eccentricityX: lx / 6,
      eccentricityY: 0,
    };
  }

  const wbx = lx * ly + ly ** 2 / 3;
  const wby = lx * ly + lx ** 2 / 3;
  return {
    u: 2 * (lx + ly),
    wbx,
    wby,
    ibx: wbx * ly / 2,
    iby: wby * lx / 2,
    eccentricity: 0,
    eccentricityX: 0,
    eccentricityY: 0,
  };
}

function effectiveContourProperties(base: ContourProperties, openings: OpeningsGeometry | null): ContourProperties {
  if (!openings || openings.removedLength <= 1e-9) return base;
  return {
    ...openings.properties,
    eccentricity: Math.hypot(openings.properties.eccentricityX, openings.properties.eccentricityY),
  };
}

/**
 * Расчёт по СП 63.13330.2018, п. 8.1.46–8.1.52.
 * Геометрия — мм, напряжения — МПа, силы — кН, моменты — кН·м.
 * Область: внутренняя грузовая площадка или торец пилона; отверстия — по приложению А4 пособия.
 */
export function calculatePunching(input: CalculationInput): CalculationResult {
  const issues: CalculationIssue[] = [];
  const positive = (value: number) => Number.isFinite(value) && value > 0;
  const nonNegative = (value: number) => Number.isFinite(value) && value >= 0;

  if (!positive(input.slabThickness)) {
    issues.push(issue("slab", "error", "Проверьте толщину плиты", "Толщина плиты должна быть больше нуля."));
  }
  if (!positive(input.h0x) || !positive(input.h0y)) {
    issues.push(issue("h0", "error", "Проверьте рабочие высоты", "h0x и h0y должны быть больше нуля."));
  }
  if (input.columnShape === "rectangular" && (!positive(input.columnA) || !positive(input.columnB))) {
    issues.push(issue("column", "error", "Проверьте сечение колонны", "Размеры a и b должны быть больше нуля."));
  }
  if (input.columnShape === "pylonEnd" && !positive(input.columnA)) {
    issues.push(issue("column", "error", "Проверьте толщину пилона", "Толщина пилона a должна быть больше нуля."));
  }
  if (input.columnShape === "circular" && !positive(input.columnD)) {
    issues.push(issue("column", "error", "Проверьте диаметр колонны", "Диаметр D должен быть больше нуля."));
  }
  if (!positive(input.rbt) || !positive(input.gammaB)) {
    issues.push(issue("rbt", "error", "Проверьте характеристики бетона", "Rbt и γbi должны быть больше нуля."));
  }
  if (!positive(input.force)) {
    issues.push(issue("force", "error", "Задайте сосредоточенную силу", "Расчётная сила F должна быть больше нуля."));
  }
  if (!nonNegative(input.momentX) || !nonNegative(input.momentY)) {
    issues.push(issue("moments", "error", "Проверьте моменты", "В расчёт вводят абсолютные значения Mx и My."));
  }

  const h0 = positive(input.h0x) && positive(input.h0y) ? 0.5 * (input.h0x + input.h0y) : 0;
  if (h0 > 0 && positive(input.slabThickness) && h0 >= input.slabThickness) {
    issues.push(issue("h0-slab", "error", "Рабочая высота больше толщины плиты", "Приведённая высота h0 должна быть меньше h."));
  }

  const rbtDesign = positive(input.rbt) && positive(input.gammaB) ? input.rbt * input.gammaB : 0;
  const rsw = STEEL_CLASSES.find((item) => item.id === input.steelClass)?.rsw ?? 0;
  const isCircular = input.columnShape === "circular";
  const isPylonEnd = input.columnShape === "pylonEnd";
  const baseA = isCircular ? input.columnD : input.columnA;
  const baseB = isCircular || isPylonEnd ? baseA : input.columnB;
  const contourA = baseA + h0;
  const contourB = baseB + h0;
  const geometryValid = h0 > 0 && positive(baseA) && positive(baseB) && positive(input.slabThickness);
  const baseGeometry = geometryValid
    ? contourProperties(input.columnShape, contourA, contourB)
    : contourProperties("rectangular", 0, 0);
  const openings = input.openings ?? [];
  const openingsGeometry = geometryValid && openings.length > 0
    ? evaluateOpenings(openings, {
      columnShape: input.columnShape,
      slabThickness: input.slabThickness,
      baseA,
      baseB,
      contourA,
      contourB,
    })
    : null;

  openingsGeometry?.items.forEach((opening, index) => {
    const label = `Отверстие ${index + 1}`;
    if (!opening.isDimensionValid) {
      issues.push(issue(
        `opening-${opening.id}-dimensions`,
        "error",
        `${label}: проверьте размеры`,
        "Координаты должны быть конечными числами; диаметр или стороны отверстия должны быть больше нуля.",
      ));
    } else if (opening.overlapsLoadArea) {
      issues.push(issue(
        `opening-${opening.id}-overlap`,
        "error",
        `${label}: пересечение с грузовой площадкой`,
        "Отверстие не должно касаться или пересекать сечение колонны / площадку передачи нагрузки. Такая схема требует отдельной проверки.",
      ));
    }
  });

  const geometry = effectiveContourProperties(baseGeometry, openingsGeometry);
  if (openingsGeometry && openingsGeometry.removedLength > 0 && openingsGeometry.properties.u <= 1e-9) {
    issues.push(issue(
      "openings-remove-contour",
      "error",
      "Расчётный контур полностью исключён",
      "Заданные отверстия исключают все участки контура. Проверьте геометрию или выполните отдельный расчёт.",
    ));
  }

  const { u, wbx, wby, ibx, iby, eccentricity, eccentricityX, eccentricityY } = geometry;
  const ab = u * h0;
  const fbUlt = rbtDesign * ab / 1000;
  const mbxUlt = rbtDesign * wbx * h0 / 1e6;
  const mbyUlt = rbtDesign * wby * h0 / 1e6;

  const asw = positive(input.barDiameter) && positive(input.legs)
    ? input.legs * Math.PI * input.barDiameter ** 2 / 4
    : 0;
  const qsw = input.hasTransverse && positive(input.spacing) && rsw > 0
    ? rsw * asw / input.spacing
    : 0;
  const fswRaw = 0.8 * qsw * u / 1000;
  const mswxRaw = 0.8 * qsw * wbx / 1e6;
  const mswyRaw = 0.8 * qsw * wby / 1e6;
  const reinforcementEffective = input.hasTransverse && fswRaw >= 0.25 * fbUlt && fswRaw > 0;
  const reinforcementIgnored = input.hasTransverse && !reinforcementEffective;
  const fswUlt = reinforcementEffective ? Math.min(fswRaw, fbUlt) : 0;
  const mswxUlt = reinforcementEffective ? Math.min(mswxRaw, mbxUlt) : 0;
  const mswyUlt = reinforcementEffective ? Math.min(mswyRaw, mbyUlt) : 0;
  const fUlt = fbUlt + fswUlt;
  const mxUlt = mbxUlt + mswxUlt;
  const myUlt = mbyUlt + mswyUlt;

  if (input.hasTransverse) {
    if (!positive(input.barDiameter) || !positive(input.legs) || !positive(input.spacing)) {
      issues.push(issue("asw", "error", "Проверьте поперечную арматуру", "Диаметр, число ветвей и шаг должны быть больше нуля."));
    }
    if (!positive(input.radialSpacing) || !positive(input.firstRow) || !positive(input.zoneLength)) {
      issues.push(issue("zone", "error", "Проверьте зону армирования", "Все размеры зоны армирования должны быть больше нуля."));
    }
    if (h0 > 0 && positive(input.radialSpacing) && (input.radialSpacing > h0 / 3 || input.radialSpacing > 300)) {
      issues.push(issue(
        "radial-spacing",
        "error",
        "Шаг перпендикулярно контуру превышен",
        `Для принятой расчётной модели требуется sr ≤ min(h0/3; 300) = ${Math.min(h0 / 3, 300).toFixed(1)} мм.`,
        "10.3.17",
      ));
    }
    if (h0 > 0 && positive(input.firstRow) && (input.firstRow < h0 / 3 || input.firstRow > h0 / 2)) {
      issues.push(issue(
        "first-row",
        "error",
        "Первый ряд расположен неверно",
        `Расстояние от грузовой площадки должно быть от ${(h0 / 3).toFixed(1)} до ${(h0 / 2).toFixed(1)} мм.`,
        "10.3.17",
      ));
    }
    if (h0 > 0 && positive(input.zoneLength) && input.zoneLength < 1.5 * h0) {
      issues.push(issue(
        "zone-length",
        "error",
        "Зона армирования слишком узкая",
        `Ширина зоны от грузовой площадки должна быть не менее 1,5h0 = ${(1.5 * h0).toFixed(1)} мм.`,
        "10.3.17",
      ));
    }
    const maxParallelSpacing = geometryValid ? Math.min(contourA, contourB) / 4 : 0;
    if (positive(input.spacing) && maxParallelSpacing > 0 && input.spacing > maxParallelSpacing) {
      issues.push(issue(
        "parallel-spacing",
        "error",
        "Шаг вдоль контура превышен",
        `Шаг sw должен быть не более 1/4 меньшей стороны контура: ${maxParallelSpacing.toFixed(1)} мм.`,
        "10.3.17",
      ));
    }
    if (reinforcementIgnored && fbUlt > 0) {
      issues.push(issue(
        "reinforcement-minimum",
        "warning",
        "Поперечная арматура не учитывается",
        `Fsw,ult = ${forceToTf(fswRaw).toFixed(1)} тс < 0,25Fb,ult = ${forceToTf(0.25 * fbUlt).toFixed(1)} тс. Расчёт выполнен только по бетону.`,
        "8.1.48",
      ));
    }
  }

  const force = Math.abs(input.force);
  const inputMomentX = Math.abs(input.momentX);
  const inputMomentY = Math.abs(input.momentY);
  // Для несимметричного контура сила приложена с эксцентриситетом относительно
  // его центра тяжести. Знаки внешних моментов не задаются, поэтому дополнительные
  // моменты F·|yc| и F·|xc| консервативно складываются с абсолютными Mx и My.
  const forceMomentX = force * Math.abs(eccentricityY) / 1000;
  const forceMomentY = force * Math.abs(eccentricityX) / 1000;
  const forceMoment = forceMomentY;
  const designMomentX = inputMomentX + forceMomentX;
  const designMomentY = inputMomentY + forceMomentY;
  const forceRatio = fUlt > 0 ? finiteRatio(force / fUlt) : 999;
  const momentXRatio = mxUlt > 0 ? finiteRatio(designMomentX / mxUlt) : designMomentX > 0 ? 999 : 0;
  const momentYRatio = myUlt > 0 ? finiteRatio(designMomentY / myUlt) : designMomentY > 0 ? 999 : 0;
  const momentSum = momentXRatio + momentYRatio;
  const externalMomentXRatio = mxUlt > 0 ? finiteRatio(inputMomentX / mxUlt) : inputMomentX > 0 ? 999 : 0;
  const externalMomentYRatio = myUlt > 0 ? finiteRatio(inputMomentY / myUlt) : inputMomentY > 0 ? 999 : 0;
  // Ограничение доли моментов относится к внешним Mx/My. Эквивалентный F·e
  // уже учтён в совместном условии и не дублируется в этом ограничении.
  const limitMomentSum = externalMomentXRatio + externalMomentYRatio;
  const momentLimit = 0.5 * forceRatio;
  const momentCriterion = limitMomentSum > 0 && momentLimit > 0 ? finiteRatio(limitMomentSum / momentLimit) : limitMomentSum > 0 ? 999 : 0;
  const interaction = forceRatio + momentSum;

  let outer: OuterContourResult | null = null;
  if (input.hasTransverse && geometryValid && positive(input.zoneLength)) {
    const outerA = baseA + 2 * input.zoneLength + h0;
    const outerB = baseB + 2 * input.zoneLength + h0;
    const outerBaseGeometry = contourProperties(input.columnShape, outerA, outerB);
    const outerOpenings = openings.length > 0
      ? evaluateOpenings(openings, {
        columnShape: input.columnShape,
        slabThickness: input.slabThickness,
        baseA,
        baseB,
        contourA: outerA,
        contourB: outerB,
      })
      : null;
    const outerGeometry = effectiveContourProperties(outerBaseGeometry, outerOpenings);
    const outerU = outerGeometry.u;
    const outerFbUlt = rbtDesign * outerU * h0 / 1000;
    // За границей армирования контур проверяется по бетону. Отверстия вырезают
    // внешний контур по тем же касательным; эксцентриситет пересчитывается заново.
    const outerMbxUlt = rbtDesign * outerGeometry.wbx * h0 / 1e6;
    const outerMbyUlt = rbtDesign * outerGeometry.wby * h0 / 1e6;
    const outerForceMomentX = force * Math.abs(outerGeometry.eccentricityY) / 1000;
    const outerForceMomentY = force * Math.abs(outerGeometry.eccentricityX) / 1000;
    const outerDesignMomentX = inputMomentX + outerForceMomentX;
    const outerDesignMomentY = inputMomentY + outerForceMomentY;
    const outerForceRatio = outerFbUlt > 0 ? finiteRatio(force / outerFbUlt) : 999;
    const outerMomentXRatio = outerMbxUlt > 0 ? finiteRatio(outerDesignMomentX / outerMbxUlt) : outerDesignMomentX > 0 ? 999 : 0;
    const outerMomentYRatio = outerMbyUlt > 0 ? finiteRatio(outerDesignMomentY / outerMbyUlt) : outerDesignMomentY > 0 ? 999 : 0;
    const outerRatio = outerForceRatio + outerMomentXRatio + outerMomentYRatio;
    outer = {
      u: outerU,
      u0: outerBaseGeometry.u,
      removedLength: outerOpenings?.removedLength ?? 0,
      fbUlt: outerFbUlt,
      mbxUlt: outerMbxUlt,
      mbyUlt: outerMbyUlt,
      eccentricity: outerGeometry.eccentricity,
      eccentricityX: outerGeometry.eccentricityX,
      eccentricityY: outerGeometry.eccentricityY,
      forceMoment: outerForceMomentY,
      forceMomentX: outerForceMomentX,
      forceMomentY: outerForceMomentY,
      designMomentX: outerDesignMomentX,
      designMomentY: outerDesignMomentY,
      forceRatio: outerForceRatio,
      momentXRatio: outerMomentXRatio,
      momentYRatio: outerMomentYRatio,
      ratio: outerRatio,
      pass: outerRatio <= 1 + 1e-9,
      openings: outerOpenings,
    };
  }

  const hasErrors = issues.some((item) => item.severity === "error");
  const interactionPass = interaction <= 1 + 1e-9;
  const momentsPass = limitMomentSum <= momentLimit + 1e-9;
  const outerPass = outer?.pass ?? true;
  const pass = !hasErrors && interactionPass && momentsPass && outerPass;
  const utilization = Math.max(interaction, momentCriterion, outer?.ratio ?? 0);

  if (!hasErrors && !interactionPass) {
    issues.push(issue("interaction", "error", "Совместное действие силы и моментов не обеспечено", "Сумма отношений в условии (8.95) или (8.96) превышает 1.", "8.1.49–8.1.50"));
  }
  if (!hasErrors && !momentsPass) {
    issues.push(issue("moment-limit", "error", "Превышена допустимая доля моментов", "Mx/Mx,ult + My/My,ult должно быть не более 0,5F/Fult.", "8.1.46, 8.1.49–8.1.50"));
  }
  if (!hasErrors && !outerPass) {
    issues.push(issue("outer", "error", "Не пройден внешний контур", "За границей расположения поперечной арматуры сумма F/Fb,ult + Mx/Mbx,ult + My/Mby,ult превышает 1.", "8.1.48"));
  }

  return {
    isValid: !hasErrors,
    pass,
    h0,
    rbtDesign,
    rsw,
    u,
    u0: baseGeometry.u,
    removedLength: openingsGeometry?.removedLength ?? 0,
    ab,
    contourA,
    contourB,
    wbx,
    wby,
    ibx,
    iby,
    fbUlt,
    mbxUlt,
    mbyUlt,
    asw,
    qsw,
    fswRaw,
    fswUlt,
    fUlt,
    mswxRaw,
    mswyRaw,
    mswxUlt,
    mswyUlt,
    mxUlt,
    myUlt,
    forceRatio,
    momentXRatio,
    momentYRatio,
    eccentricity,
    eccentricityX,
    eccentricityY,
    forceMoment,
    forceMomentX,
    forceMomentY,
    designMomentX,
    designMomentY,
    momentSum,
    limitMomentSum,
    momentLimit,
    momentCriterion,
    interaction,
    utilization,
    reinforcementEffective,
    reinforcementIgnored,
    openings: openingsGeometry,
    outer,
    issues,
  };
}
