import { Check, TriangleAlert, WandSparkles, X } from "lucide-react";
import { forceToTf, momentToTfm, type CalculationInput, type CalculationResult } from "../engine/punching";
import type { ReinforcementSuggestion } from "../engine/reinforcement-design";
import { Button } from "./Button";
import { formatNumber, formatPercent } from "./format";
import { cn } from "./utils";

interface ResultsPanelProps {
  input: CalculationInput;
  result: CalculationResult;
  suggestion?: ReinforcementSuggestion | null;
  onApplySuggestion?: (input: CalculationInput) => void;
}

function Condition({ label, value, limit, pass, clause }: { label: string; value: string; limit: string; pass: boolean; clause: string }) {
  return (
    <div className="border-t border-border py-4 first:border-t-0 first:pt-0">
      <div className="flex items-start gap-3">
        <span className={cn("mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full", pass ? "bg-[var(--success)] text-[var(--success-soft)]" : "bg-[var(--danger)] text-[var(--danger-soft)]")}>
          {pass ? <Check className="h-3.5 w-3.5" aria-hidden="true" /> : <X className="h-3.5 w-3.5" aria-hidden="true" />}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex items-baseline justify-between gap-3">
            <p className="text-sm font-medium">{label}</p>
            <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">{clause}</span>
          </div>
          <p className="mt-1.5 font-mono text-sm text-muted-foreground">{value} <span className="text-foreground">≤ {limit}</span></p>
        </div>
      </div>
    </div>
  );
}

export function ResultsPanel({ input, result, suggestion, onApplySuggestion }: ResultsPanelProps) {
  const status = !result.isValid ? "invalid" : result.pass ? "pass" : "fail";
  const hasMoments = input.momentX > 0 || input.momentY > 0;
  const isPylonEnd = input.columnShape === "pylonEnd";

  return (
    <aside className="no-print order-2 min-w-0 border border-border bg-card lg:order-3 xl:sticky xl:top-24 xl:self-start" aria-live="polite">
      <div className={cn(
        "border-b border-border p-5 transition-colors sm:p-6",
        status === "pass" && "bg-[var(--success-soft)]",
        status === "fail" && "bg-[var(--danger-soft)]",
        status === "invalid" && "bg-[var(--warning-soft)]",
      )}>
        <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-foreground/70">03 / Результат</p>
        <div className="mt-4 flex items-end justify-between gap-4">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight">
              {status === "pass" ? "Прочность обеспечена" : status === "fail" ? "Прочность не обеспечена" : "Проверьте данные"}
            </h2>
            <p className="mt-1 text-sm text-foreground/75">
              {status === "invalid" ? "Есть ошибки в исходных параметрах" : "Коэффициент использования"}
            </p>
          </div>
          {status !== "invalid" ? <span className="font-mono text-3xl font-semibold tracking-tight">{formatPercent(result.utilization)}</span> : null}
        </div>
        {status !== "invalid" ? (
          <div
            className="mt-5 h-1.5 overflow-hidden bg-foreground/15"
            role="progressbar"
            aria-label="Коэффициент использования несущей способности"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={Math.round(Math.min(result.utilization, 1) * 100)}
          >
            <div
              className={cn("h-full origin-left transition-transform duration-200", result.pass ? "bg-[var(--success)]" : "bg-[var(--danger)]")}
              style={{ transform: `scaleX(${Math.min(Math.max(result.utilization, 0), 1)})` }}
            />
          </div>
        ) : null}
      </div>

      {suggestion ? (
        <div className="border-b border-border bg-[var(--primary-soft)] p-5 sm:p-6">
          <div className="flex items-start gap-3">
            <WandSparkles className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
            <div>
              <h3 className="text-sm font-semibold">Требуется поперечная арматура</h3>
              <p className="mt-1 text-xs leading-5 text-muted-foreground">Бетон без армирования не проходит. Предварительно подобрана равномерная схема:</p>
            </div>
          </div>
          <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 font-mono text-xs">
            <div><dt className="text-muted-foreground">Стержни</dt><dd className="mt-1 font-semibold">{suggestion.input.steelClass} Ø{formatNumber(suggestion.input.barDiameter, 0)}</dd></div>
            <div><dt className="text-muted-foreground">Ветви / Asw</dt><dd className="mt-1">{formatNumber(suggestion.input.legs, 0)} / {formatNumber(suggestion.result.asw, 1)} мм²</dd></div>
            <div><dt className="text-muted-foreground">sw / sr</dt><dd className="mt-1">{formatNumber(suggestion.input.spacing, 0)} / {formatNumber(suggestion.input.radialSpacing, 0)} мм</dd></div>
            <div><dt className="text-muted-foreground">Sone / Lз</dt><dd className="mt-1">{formatNumber(suggestion.input.firstRow, 0)} / {formatNumber(suggestion.input.zoneLength, 0)} мм</dd></div>
          </dl>
          <p className="mt-4 font-mono text-xs">Проверка со схемой: {formatNumber(suggestion.result.utilization, 3)} ≤ 1,000</p>
          <Button
            type="button"
            className="mt-4 min-h-11 w-full cursor-pointer rounded-none bg-primary text-primary-foreground hover:bg-primary/90"
            onClick={() => onApplySuggestion?.(suggestion.input)}
          >
            Применить и пересчитать
          </Button>
          <p className="mt-3 text-[11px] leading-4 text-muted-foreground">Схема показана на чертеже, но до применения не влияет на результат. Анкеровку и конструирование узла проверить отдельно.</p>
        </div>
      ) : null}

      {!input.hasTransverse && result.isValid && !result.pass && !suggestion ? (
        <div className="border-b border-border bg-[var(--warning-soft)] p-5 text-xs leading-5 text-foreground sm:px-6">
          Стандартная схема не подобрана автоматически. Увеличьте рабочую высоту или класс бетона либо задайте армирование вручную и проверьте его параметры.
        </div>
      ) : null}

      {input.openings.length > 0 && result.openings ? (
        <div className="border-b border-border p-5 text-xs leading-5 text-muted-foreground sm:px-6">
          <p className="font-semibold text-foreground">Отверстия · приложение А4</p>
          <p className="mt-1">
            Учитываются по условию s &lt; 6h: {result.openings.items.filter((item) => item.considered).length} из {input.openings.length}; 6h = {formatNumber(6 * input.slabThickness, 0)} мм.
          </p>
          <p className="mt-1 font-mono">u = u0 − Δu = {formatNumber(result.u0, 1)} − {formatNumber(result.removedLength, 1)} = {formatNumber(result.u, 1)} мм</p>
          {result.removedLength > 0 ? (
            <>
              <p className="mt-1 font-mono">xc = {formatNumber(result.eccentricityX, 1)} мм; yc = {formatNumber(result.eccentricityY, 1)} мм</p>
              <p className="mt-1 font-mono">F·|yc| = {formatNumber(momentToTfm(result.forceMomentX), 3)}; F·|xc| = {formatNumber(momentToTfm(result.forceMomentY), 3)} тс·м</p>
            </>
          ) : null}
        </div>
      ) : null}

      {isPylonEnd && input.openings.length === 0 && result.h0 > 0 ? (
        <div className="border-b border-border p-5 text-xs leading-5 text-muted-foreground sm:px-6">
          <p className="font-semibold text-foreground">П-образный контур · приложение А5</p>
          <p className="mt-1 font-mono">u = 3(a + h0) = {formatNumber(result.u, 1)} мм</p>
          <p className="mt-1 font-mono">e = (a + h0)/6 = {formatNumber(result.eccentricity, 1)} мм; F·e = {formatNumber(momentToTfm(result.forceMoment), 3)} тс·м</p>
          <p className="mt-1">My,расч = {formatNumber(momentToTfm(input.momentY), 3)} + {formatNumber(momentToTfm(result.forceMoment), 3)} = {formatNumber(momentToTfm(result.designMomentY), 3)} тс·м</p>
        </div>
      ) : null}

      <div className="p-5 sm:p-6">
        <h3 className="mb-4 text-sm font-semibold uppercase tracking-[0.12em]">Контролирующие условия</h3>
        <Condition
          label="Сила и моменты"
          value={formatNumber(result.interaction, 3)}
          limit="1,000"
          pass={result.interaction <= 1}
          clause={input.hasTransverse ? "8.96" : "8.95"}
        />
        {hasMoments ? (
          <Condition
            label="Доля моментов"
            value={formatNumber(result.limitMomentSum, 3)}
            limit={formatNumber(result.momentLimit, 3)}
            pass={result.limitMomentSum <= result.momentLimit}
            clause="8.1.46"
          />
        ) : null}
        {result.outer ? (
          <Condition
            label="Внешний контур"
            value={formatNumber(result.outer.ratio, 3)}
            limit="1,000"
            pass={result.outer.pass}
            clause="8.1.48"
          />
        ) : null}
      </div>

      <div className="border-t border-border p-5 sm:p-6">
        <h3 className="mb-4 text-sm font-semibold uppercase tracking-[0.12em]">Несущая способность</h3>
        <dl className="space-y-3 font-mono text-sm">
          <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Fb,ult</dt><dd>{formatNumber(forceToTf(result.fbUlt))} тс</dd></div>
          {input.hasTransverse ? <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Fsw,ult</dt><dd>{formatNumber(forceToTf(result.fswUlt))} тс</dd></div> : null}
          <div className="flex justify-between gap-4 border-t border-border pt-3 font-semibold"><dt>Fult</dt><dd>{formatNumber(forceToTf(result.fUlt))} тс</dd></div>
          <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Mbx,ult</dt><dd>{formatNumber(momentToTfm(result.mbxUlt))} тс·м</dd></div>
          <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Mby,ult</dt><dd>{formatNumber(momentToTfm(result.mbyUlt))} тс·м</dd></div>
          {input.hasTransverse ? (
            <>
              <div className="flex justify-between gap-4"><dt className="text-muted-foreground">Mx,ult</dt><dd>{formatNumber(momentToTfm(result.mxUlt))} тс·м</dd></div>
              <div className="flex justify-between gap-4"><dt className="text-muted-foreground">My,ult</dt><dd>{formatNumber(momentToTfm(result.myUlt))} тс·м</dd></div>
            </>
          ) : null}
        </dl>
      </div>

      {result.issues.length > 0 ? (
        <div className="border-t border-border p-5 sm:p-6">
          <h3 className="mb-4 text-sm font-semibold uppercase tracking-[0.12em]">Замечания</h3>
          <ul className="space-y-4">
            {result.issues.map((item) => (
              <li key={item.code} className="flex gap-3">
                <TriangleAlert className={cn(
                  "mt-0.5 h-4 w-4 shrink-0",
                  item.severity === "warning" ? "text-[var(--warning)]" : item.severity === "info" ? "text-primary" : "text-[var(--danger)]",
                )} aria-hidden="true" />
                <div>
                  <p className="text-sm font-medium leading-5">{item.title}</p>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">{item.detail}</p>
                  {item.clause ? <p className="mt-1 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">СП 63 · {item.clause}</p> : null}
                </div>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

    </aside>
  );
}
