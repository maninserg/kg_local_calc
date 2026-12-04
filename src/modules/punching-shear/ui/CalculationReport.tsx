import type { ReactNode } from "react";
import {
  forceToTf,
  momentToTfm,
  qswToKgfPerMm,
  stressToKgfCm2,
  type CalculationInput,
  type CalculationResult,
} from "../engine/punching";
import type { ReinforcementSuggestion } from "../engine/reinforcement-design";
import { formatNumber } from "./format";

interface CalculationReportProps {
  input: CalculationInput;
  result: CalculationResult;
  suggestion?: ReinforcementSuggestion | null;
}

function Formula({ children, value }: { children: ReactNode; value: string }) {
  return (
    <div className="grid gap-1 border-t border-border py-3 font-mono text-[13px] leading-6 sm:grid-cols-[minmax(0,1fr)_auto] sm:gap-4">
      <div className="min-w-0 text-muted-foreground">{children}</div>
      <div className="font-medium text-foreground">{value}</div>
    </div>
  );
}

export function CalculationReport({ input, result, suggestion }: CalculationReportProps) {
  const isRectangular = input.columnShape === "rectangular";
  const isPylonEnd = input.columnShape === "pylonEnd";
  const hasOpenings = input.openings.length > 0;
  const openingsAffectContour = result.removedLength > 0;
  const hasEccentricity = Math.hypot(result.eccentricityX, result.eccentricityY) > 1e-6;
  const hasReinforcementSection = input.hasTransverse || Boolean(suggestion);
  return (
    <article className="calculation-report">
      <section>
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="text-lg font-semibold tracking-tight">Расчётная записка</h2>
          <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">п. 8.1.46–8.1.52</span>
        </div>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          {isPylonEnd
            ? "Торец пилона толщиной a; все три участка П-образного контура равны a + h0. Длина пилона в расчётной геометрии не участвует (приложение А5 пособия, рис. 4.9)."
            : `${isRectangular ? "Прямоугольная" : "Круглая"} внутренняя грузовая площадка; замкнутый контур на расстоянии 0,5h0.`} {hasOpenings ? "Отверстия проверяются по приложению А4 пособия: при s < 6h исключается участок контура между касательными из центра тяжести площадки. " : ""}Геометрия — мм; Rbt и Rsw — кгс/см²; qsw — кгс/мм; силы — тс; моменты — тс·м. Соотношение: 1 тс = 1000 кгс = 9,80665 кН.
        </p>
      </section>

      <section className="mt-6">
        <h3 className="mb-2 text-sm font-semibold uppercase tracking-[0.12em]">1. Геометрия и бетон</h3>
        <Formula value={`${formatNumber(result.h0, 1)} мм`}>
          h<sub>0</sub> = (h<sub>0x</sub> + h<sub>0y</sub>) / 2 = ({formatNumber(input.h0x, 1)} + {formatNumber(input.h0y, 1)}) / 2
        </Formula>
        <Formula value={`${formatNumber(hasOpenings ? result.u0 : result.u, 1)} мм`}>
          {isPylonEnd ? (
            <>L = a + h<sub>0</sub> = {formatNumber(result.contourA, 1)}; &nbsp; u<sub>0</sub> = 3L = 3(a + h<sub>0</sub>) = 3 · ({formatNumber(input.columnA, 1)} + {formatNumber(result.h0, 1)})</>
          ) : isRectangular ? (
            <>u<sub>0</sub> = 2[(a + h<sub>0</sub>) + (b + h<sub>0</sub>)]</>
          ) : (
            <>u<sub>0</sub> = π(D + h<sub>0</sub>)</>
          )}
        </Formula>
        {hasOpenings && result.openings ? (
          <>
            <Formula value={`${result.openings.items.filter((item) => item.considered).length} из ${input.openings.length}; 6h = ${formatNumber(6 * input.slabThickness, 0)} мм`}>
              Отверстие учитывается при s<sub>i</sub> &lt; 6h, где s<sub>i</sub> — минимальное расстояние от края / угла площадки до отверстия. При s<sub>i</sub> ≥ 6h контур не изменяется <span className="text-xs">(приложение А4, рис. 4.8)</span>
            </Formula>
            <Formula value={`${formatNumber(result.u, 1)} мм`}>
              u = u<sub>0</sub> − Δu = {formatNumber(result.u0, 1)} − {formatNumber(result.removedLength, 1)}; Δu — длина объединённого множества исключаемых участков между касательными
            </Formula>
          </>
        ) : null}
        {isPylonEnd && !hasOpenings ? (
          <Formula value={`${formatNumber(result.eccentricity, 1)} мм`}>
            e = x<sub>c</sub> = L/6 = (a + h<sub>0</sub>)/6 = {formatNumber(result.contourA, 1)}/6 — смещение центра тяжести контура от центра торца
          </Formula>
        ) : null}
        {openingsAffectContour ? (
          <Formula value={`xc = ${formatNumber(result.eccentricityX, 1)}; yc = ${formatNumber(result.eccentricityY, 1)} мм`}>
            Центр тяжести оставшегося тонкого контура: x<sub>c</sub> = ∫x ds / u, y<sub>c</sub> = ∫y ds / u; интегрирование выполняется по всем сохранённым прямым и дуговым участкам
          </Formula>
        ) : null}
        <Formula value={`${formatNumber(result.ab, 0)} мм²`}>
          A<sub>b</sub> = u · h<sub>0</sub> = {formatNumber(result.u, 1)} · {formatNumber(result.h0, 1)}
        </Formula>
        <Formula value={`${formatNumber(stressToKgfCm2(result.rbtDesign), 3)} кгс/см²`}>
          R<sub>bt,расч</sub> = R<sub>bt</sub> · γ<sub>bi</sub> = {formatNumber(stressToKgfCm2(input.rbt), 3)} · {formatNumber(input.gammaB, 3)}
        </Formula>
        <Formula value={`${formatNumber(forceToTf(result.fbUlt), 2)} тс`}>
          F<sub>b,ult</sub> = R<sub>bt,расч</sub> · A<sub>b</sub> / 10⁵ <span className="text-xs">(8.88)</span>
        </Formula>
      </section>

      <section className="mt-6">
        <h3 className="mb-2 text-sm font-semibold uppercase tracking-[0.12em]">2. Моменты сопротивления контура</h3>
        <Formula value={`${formatNumber(result.wbx, 0)} мм²`}>
          {openingsAffectContour ? (
            <>W<sub>bx</sub> = I<sub>bx,c</sub> / max|y − y<sub>c</sub>|, I<sub>bx,c</sub> = ∫(y − y<sub>c</sub>)² ds</>
          ) : isPylonEnd ? (
            <>W<sub>bx</sub> = 7L²/6 = 7(a + h<sub>0</sub>)²/6 = 7 · {formatNumber(result.contourA, 1)}²/6</>
          ) : isRectangular ? (
            <>W<sub>bx</sub> = (a + h<sub>0</sub>)(b + h<sub>0</sub>) + (b + h<sub>0</sub>)² / 3</>
          ) : (
            <>W<sub>bx</sub> = π(D + h<sub>0</sub>)² / 4</>
          )}
        </Formula>
        <Formula value={`${formatNumber(result.wby, 0)} мм²`}>
          {openingsAffectContour ? (
            <>W<sub>by</sub> = I<sub>by,c</sub> / max|x − x<sub>c</sub>|, I<sub>by,c</sub> = ∫(x − x<sub>c</sub>)² ds</>
          ) : isPylonEnd ? (
            <>W<sub>by</sub> = L²/2 = (a + h<sub>0</sub>)²/2 = {formatNumber(result.contourA, 1)}²/2</>
          ) : isRectangular ? (
            <>W<sub>by</sub> = (a + h<sub>0</sub>)(b + h<sub>0</sub>) + (a + h<sub>0</sub>)² / 3</>
          ) : (
            <>W<sub>by</sub> = W<sub>bx</sub></>
          )}
        </Formula>
        {hasEccentricity ? (
          <>
            <Formula value={`${formatNumber(momentToTfm(result.forceMomentX), 3)} / ${formatNumber(momentToTfm(result.forceMomentY), 3)} тс·м`}>
              M<sub>F,x</sub> = F · |y<sub>c</sub>| / 1000; M<sub>F,y</sub> = F · |x<sub>c</sub>| / 1000 — дополнительные моменты от смещения центра тяжести контура
            </Formula>
            <Formula value={`${formatNumber(momentToTfm(result.designMomentX), 3)} / ${formatNumber(momentToTfm(result.designMomentY), 3)} тс·м`}>
              M<sub>x,расч</sub> = M<sub>x</sub> + M<sub>F,x</sub>; M<sub>y,расч</sub> = M<sub>y</sub> + M<sub>F,y</sub>; абсолютные значения складываются консервативно
            </Formula>
          </>
        ) : null}
        <Formula value={`${formatNumber(momentToTfm(result.mbxUlt), 2)} тс·м`}>
          M<sub>bx,ult</sub> = R<sub>bt,расч</sub> · W<sub>bx</sub> · h<sub>0</sub> / 10⁸ <span className="text-xs">(8.94)</span>
        </Formula>
        <Formula value={`${formatNumber(momentToTfm(result.mbyUlt), 2)} тс·м`}>
          M<sub>by,ult</sub> = R<sub>bt,расч</sub> · W<sub>by</sub> · h<sub>0</sub> / 10⁸
        </Formula>
      </section>

      {input.hasTransverse ? (
        <section className="mt-6">
          <h3 className="mb-2 text-sm font-semibold uppercase tracking-[0.12em]">3. Поперечная арматура</h3>
          <Formula value={`${input.steelClass} Ø${formatNumber(input.barDiameter, 0)}; n = ${formatNumber(input.legs, 0)}`}>
            Равномерное расположение вертикальных стержней{isPylonEnd ? " по трём сторонам П-образного контура" : ""}; контур арматуры совпадает с основным, W<sub>sw</sub> = W<sub>b</sub>
          </Formula>
          <Formula value={`Sone = ${formatNumber(input.firstRow, 0)}; sr = ${formatNumber(input.radialSpacing, 0)}; sw = ${formatNumber(input.spacing, 0)} мм`}>
            Размеры размещения: h<sub>0</sub>/3 ≤ Sone ≤ h<sub>0</sub>/2; sr ≤ min(h<sub>0</sub>/3; 300)
          </Formula>
          <Formula value={`${formatNumber(input.zoneLength, 0)} мм ≥ ${formatNumber(1.5 * result.h0, 0)} мм`}>
            L<sub>з</sub> — ширина зоны армирования от грани грузовой площадки; внешний контур расположен ещё на h<sub>0</sub>/2
          </Formula>
          <Formula value={`${formatNumber(result.asw, 2)} мм²`}>
            A<sub>sw</sub> = n · πd² / 4 = {formatNumber(input.legs, 0)} · π · {formatNumber(input.barDiameter, 1)}² / 4
          </Formula>
          <Formula value={`${formatNumber(qswToKgfPerMm(result.qsw), 2)} кгс/мм`}>
            q<sub>sw</sub> = R<sub>sw</sub>A<sub>sw</sub> / (100s<sub>w</sub>) = {formatNumber(stressToKgfCm2(result.rsw), 0)} · {formatNumber(result.asw, 2)} / (100 · {formatNumber(input.spacing, 1)}) <span className="text-xs">(8.92)</span>
          </Formula>
          <Formula value={`${formatNumber(forceToTf(result.fswRaw), 2)} тс`}>
            F<sub>sw,ult</sub> = 0,8q<sub>sw</sub>u / 10³ <span className="text-xs">(8.91)</span>
          </Formula>
          <Formula value={`${formatNumber(forceToTf(result.fswUlt), 2)} тс`}>
            Учтено: {result.reinforcementEffective ? "Fsw,ult ≥ 0,25Fb,ult; суммарная несущая способность ограничена 2Fb,ult" : "Fsw,ult < 0,25Fb,ult — вклад арматуры не учитывается"}
          </Formula>
          <Formula value={`${formatNumber(momentToTfm(result.mswxUlt), 2)} / ${formatNumber(momentToTfm(result.mswyUlt), 2)} тс·м`}>
            M<sub>sw,x(y),ult</sub> = 0,8q<sub>sw</sub>W<sub>sw,x(y)</sub> / 10⁶, W<sub>sw</sub> = W<sub>b</sub> <span className="text-xs">(8.97)</span>
          </Formula>
          {result.outer ? (
            <>
              <Formula value={`${formatNumber(forceToTf(result.outer.fbUlt), 2)} тс`}>
                Внешний контур: u = {formatNumber(result.outer.u, 1)} мм; F<sub>b,ult</sub> = R<sub>bt,расч</sub>u h<sub>0</sub> / 10⁵
              </Formula>
              <Formula value={`${formatNumber(momentToTfm(result.outer.mbxUlt), 2)} / ${formatNumber(momentToTfm(result.outer.mbyUlt), 2)} тс·м`}>
                M<sub>bx,ult</sub> / M<sub>by,ult</sub> внешнего контура — по бетону без поперечной арматуры
              </Formula>
              {result.outer.openings ? (
                <>
                  <Formula value={`${formatNumber(result.outer.u, 1)} мм`}>
                    Внешний контур с отверстиями: u<sub>в</sub> = u<sub>0,в</sub> − Δu<sub>в</sub> = {formatNumber(result.outer.u0, 1)} − {formatNumber(result.outer.removedLength, 1)}; используются те же касательные из центра площадки
                  </Formula>
                  <Formula value={`${formatNumber(momentToTfm(result.outer.designMomentX), 3)} / ${formatNumber(momentToTfm(result.outer.designMomentY), 3)} тс·м`}>
                    M<sub>x,расч,в</sub> = M<sub>x</sub> + F|y<sub>c,в</sub>|; M<sub>y,расч,в</sub> = M<sub>y</sub> + F|x<sub>c,в</sub>|; x<sub>c,в</sub> = {formatNumber(result.outer.eccentricityX, 1)} мм, y<sub>c,в</sub> = {formatNumber(result.outer.eccentricityY, 1)} мм
                  </Formula>
                </>
              ) : null}
              {isPylonEnd && !hasOpenings ? (
                <>
                  <Formula value={`${formatNumber(result.outer.eccentricity, 1)} мм`}>
                    Внешний контур также П-образный: L<sub>в</sub> = a + 2L<sub>з</sub> + h<sub>0</sub> = {formatNumber(result.contourA + 2 * input.zoneLength, 1)} мм; e<sub>в</sub> = L<sub>в</sub>/6
                  </Formula>
                  <Formula value={`${formatNumber(momentToTfm(input.momentY + result.outer.forceMoment), 3)} тс·м`}>
                    M<sub>y,расч,в</sub> = M<sub>y</sub> + F · e<sub>в</sub> / 1000 = {formatNumber(momentToTfm(input.momentY), 3)} + {formatNumber(momentToTfm(result.outer.forceMoment), 3)}
                  </Formula>
                </>
              ) : null}
            </>
          ) : null}
        </section>
      ) : null}

      {!input.hasTransverse && suggestion ? (
        <section className="mt-6">
          <h3 className="mb-2 text-sm font-semibold uppercase tracking-[0.12em]">3. Рекомендуемая поперечная арматура</h3>
          <p className="mb-2 border-l-2 border-primary bg-[var(--primary-soft)] px-3 py-2 text-xs leading-5">
            Бетон без армирования не проходит. Схема ниже показана на чертеже, но в текущем расчёте не учтена. Для включения в расчёт нажмите «Применить и пересчитать» на экране результатов.
          </p>
          <Formula value={`${suggestion.input.steelClass} Ø${formatNumber(suggestion.input.barDiameter, 0)}; n = ${formatNumber(suggestion.input.legs, 0)}; Asw = ${formatNumber(suggestion.result.asw, 1)} мм²`}>
            Предварительно подобранные равномерно распределённые вертикальные стержни
          </Formula>
          <Formula value={`sw = ${formatNumber(suggestion.input.spacing, 0)}; sr = ${formatNumber(suggestion.input.radialSpacing, 0)}; Sone = ${formatNumber(suggestion.input.firstRow, 0)} мм`}>
            Шаг вдоль контура, шаг между рядами и расстояние от колонны до первого ряда
          </Formula>
          <Formula value={`Lз = ${formatNumber(suggestion.input.zoneLength, 0)} мм; η = ${formatNumber(suggestion.result.utilization, 3)} ≤ 1,000`}>
            Ширина зоны армирования и проверка основного и внешнего контуров с рекомендуемой схемой
          </Formula>
        </section>
      ) : null}

      <section className="mt-6">
        <h3 className="mb-2 text-sm font-semibold uppercase tracking-[0.12em]">{hasReinforcementSection ? "4" : "3"}. Проверка условий</h3>
        <Formula value={`${formatNumber(result.interaction, 3)} ≤ 1,000`}>
          F/F<sub>ult</sub> + M<sub>x{hasEccentricity ? ",расч" : ""}</sub>/M<sub>x,ult</sub> + M<sub>y{hasEccentricity ? ",расч" : ""}</sub>/M<sub>y,ult</sub> = {formatNumber(result.forceRatio, 3)} + {formatNumber(result.momentXRatio, 3)} + {formatNumber(result.momentYRatio, 3)}
        </Formula>
        <Formula value={`${formatNumber(result.limitMomentSum, 3)} ≤ ${formatNumber(result.momentLimit, 3)}`}>
          M<sub>x</sub>/M<sub>x,ult</sub> + M<sub>y</sub>/M<sub>y,ult</sub> ≤ 0,5F/F<sub>ult</sub>{hasEccentricity ? " — только внешние моменты, без дополнительных моментов от эксцентриситета" : ""}
        </Formula>
        {result.outer ? (
          <Formula value={`${formatNumber(result.outer.ratio, 3)} ≤ 1,000`}>
            Внешний контур: F/F<sub>b,ult</sub> + M<sub>x{hasEccentricity || isPylonEnd ? ",расч,в" : ""}</sub>/M<sub>bx,ult</sub> + M<sub>y{hasEccentricity || isPylonEnd ? ",расч,в" : ""}</sub>/M<sub>by,ult</sub> = {formatNumber(result.outer.forceRatio, 3)} + {formatNumber(result.outer.momentXRatio, 3)} + {formatNumber(result.outer.momentYRatio, 3)}
          </Formula>
        ) : null}
      </section>

      <footer className="mt-6 border-t border-border pt-4 text-xs leading-5 text-muted-foreground">
        Схемы контуров и конструктивные размеры сверены с «Пособием по расчету и конструированию зон продавливания» (Новосибирск, 2025), рис. 2.7–2.9, 2.20, 3.1, 4.8, 4.9 и приложениями А4, А5. Область применения: внутренняя прямоугольная или круглая площадка с замкнутым контуром либо торец пилона с П-образным контуром; круглые и прямоугольные отверстия, не пересекающие грузовую площадку, учитываются по условию s &lt; 6h; при армировании — вертикальная равномерно распределённая поперечная арматура по сохранённым участкам. Крайние и угловые площадки, другие незамкнутые контуры, крестообразное армирование и отверстия иной формы требуют отдельного расчёта. Результат подлежит проверке проектировщиком.
      </footer>
    </article>
  );
}
