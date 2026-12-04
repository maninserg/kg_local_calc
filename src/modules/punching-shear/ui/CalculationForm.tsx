import { Circle, PanelRight, Plus, Square, Trash2 } from "lucide-react";
import {
  CONCRETE_CLASSES,
  STEEL_CLASSES,
  forceFromTf,
  forceToTf,
  momentFromTfm,
  momentToTfm,
  stressFromKgfCm2,
  stressToKgfCm2,
  type CalculationInput,
  type CalculationResult,
  type OpeningInput,
} from "../engine/punching";
import { formatNumber } from "./format";
import { cn } from "./utils";
import { FormSection, NumberField, SelectField } from "./FormControls";
import { Switch } from "./Switch";

interface CalculationFormProps {
  input: CalculationInput;
  result: CalculationResult;
  onChange: (input: CalculationInput) => void;
}

function createOpening(index: number): OpeningInput {
  const id = typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `opening-${Date.now()}-${index}`;
  return {
    id,
    shape: "rectangular",
    x: 700,
    y: 0,
    width: 150,
    height: 150,
    diameter: 150,
  };
}

export function CalculationForm({ input, result, onChange }: CalculationFormProps) {
  const h0 = result.h0;
  const set = <K extends keyof CalculationInput>(key: K, value: CalculationInput[K]) => {
    onChange({ ...input, [key]: value });
  };
  const updateOpening = (id: string, patch: Partial<OpeningInput>) => {
    set("openings", input.openings.map((opening) => opening.id === id ? { ...opening, ...patch } : opening));
  };

  return (
    <div className="border border-border bg-card p-5 sm:p-6">
      <div className="mb-6">
        <div className="flex items-start justify-between gap-3">
          <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-primary">01 / Исходные данные</p>
          <span className="shrink-0 whitespace-nowrap border border-border px-2 py-1 font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
            мм · тс · кгс/см²
          </span>
        </div>
        <h2 className="mt-2 text-xl font-semibold tracking-tight">Параметры узла</h2>
      </div>

      <div className="space-y-6">
        <FormSection
          title="Геометрия"
          description={input.columnShape === "pylonEnd"
            ? "Торец пилона внутри плиты; расчётный контур П-образный, разомкнут вдоль тела пилона."
            : "Грузовая площадка расположена внутри плиты, контур замкнутый."}
        >
          <div className="mb-4 grid grid-cols-2 gap-2" role="group" aria-label="Форма колонны">
            <button
              type="button"
              aria-pressed={input.columnShape === "rectangular"}
              onClick={() => set("columnShape", "rectangular")}
              className={cn(
                "flex min-h-11 cursor-pointer items-center justify-center gap-2 border px-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                input.columnShape === "rectangular"
                  ? "border-foreground bg-foreground text-background"
                  : "border-input bg-card hover:border-foreground/50",
              )}
            >
              <Square className="h-4 w-4" aria-hidden="true" /> Прямоугольная
            </button>
            <button
              type="button"
              aria-pressed={input.columnShape === "circular"}
              onClick={() => set("columnShape", "circular")}
              className={cn(
                "flex min-h-11 cursor-pointer items-center justify-center gap-2 border px-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                input.columnShape === "circular"
                  ? "border-foreground bg-foreground text-background"
                  : "border-input bg-card hover:border-foreground/50",
              )}
            >
              <Circle className="h-4 w-4" aria-hidden="true" /> Круглая
            </button>
            <button
              type="button"
              aria-pressed={input.columnShape === "pylonEnd"}
              onClick={() => set("columnShape", "pylonEnd")}
              className={cn(
                "col-span-2 flex min-h-11 cursor-pointer items-center justify-center gap-2 border px-3 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary",
                input.columnShape === "pylonEnd"
                  ? "border-foreground bg-foreground text-background"
                  : "border-input bg-card hover:border-foreground/50",
              )}
            >
              <PanelRight className="h-4 w-4" aria-hidden="true" /> Торец пилона
            </button>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <NumberField label="Толщина плиты h" value={input.slabThickness} unit="мм" onChange={(value) => set("slabThickness", value)} />
            <div className="border-l-2 border-primary/70 pl-3">
              <span className="block text-[13px] font-medium">Приведённая h0</span>
              <span className="mt-2 block font-mono text-lg">{formatNumber(h0, 1)} <small className="text-xs text-muted-foreground">мм</small></span>
              <span className="mt-1 block text-xs text-muted-foreground">(h0x + h0y) / 2</span>
            </div>
            <NumberField label="Рабочая высота h0x" value={input.h0x} unit="мм" onChange={(value) => set("h0x", value)} />
            <NumberField label="Рабочая высота h0y" value={input.h0y} unit="мм" onChange={(value) => set("h0y", value)} />
            {input.columnShape === "circular" ? (
              <div className="col-span-2">
                <NumberField label="Диаметр колонны D" value={input.columnD} unit="мм" onChange={(value) => set("columnD", value)} />
              </div>
            ) : input.columnShape === "pylonEnd" ? (
              <div className="col-span-2">
                <NumberField label="Толщина пилона a" value={input.columnA} unit="мм" onChange={(value) => set("columnA", value)} />
              </div>
            ) : (
              <>
                <NumberField label="Колонна, сторона a" value={input.columnA} unit="мм" onChange={(value) => set("columnA", value)} />
                <NumberField label="Колонна, сторона b" value={input.columnB} unit="мм" onChange={(value) => set("columnB", value)} />
              </>
            )}
          </div>
          {input.columnShape === "pylonEnd" ? (
            <p className="mt-4 bg-muted p-3 text-xs leading-5 text-muted-foreground">
              По приложению А5 пособия (рис. 4.9) все три участка контура равны a + h0. Длина пилона в расчёте не участвует. К введённому My консервативно добавляется момент F·e от смещения центра тяжести П-образного контура.
            </p>
          ) : null}
        </FormSection>

        <FormSection
          title="Отверстия в плите"
          description="Координаты центра каждого отверстия X₀, Y₀ задаются от центра тяжести сечения колонны / грузовой площадки. Ось X направлена вправо, Y — вверх."
        >
          {input.openings.length === 0 ? (
            <p className="mb-4 bg-muted p-3 text-xs leading-5 text-muted-foreground">
              Отверстия не заданы. Добавьте их при наличии рядом с площадкой опирания — необходимость учёта будет определена автоматически по приложению А4 пособия.
            </p>
          ) : null}

          <div className="space-y-4">
            {input.openings.map((opening, index) => {
              const evaluation = result.openings?.items.find((item) => item.id === opening.id);
              const status = !evaluation?.isDimensionValid
                ? "Проверьте координаты и размеры отверстия."
                : evaluation.overlapsLoadArea
                  ? "Ошибка: отверстие касается или пересекает грузовую площадку."
                  : evaluation.considered
                    ? evaluation.affectsContour
                      ? `Учитывается: s = ${formatNumber(evaluation.distance, 1)} < 6h = ${formatNumber(evaluation.limit, 1)} мм.`
                      : `s < 6h, но сектор касательных не пересекает этот контур.`
                    : `Не учитывается: s = ${formatNumber(evaluation.distance, 1)} ≥ 6h = ${formatNumber(evaluation.limit, 1)} мм.`;
              return (
                <div key={opening.id} className="border border-border p-3">
                  <div className="mb-3 flex items-center justify-between gap-3">
                    <h3 className="text-sm font-semibold">Отверстие {index + 1}</h3>
                    <button
                      type="button"
                      aria-label={`Удалить отверстие ${index + 1}`}
                      onClick={() => set("openings", input.openings.filter((item) => item.id !== opening.id))}
                      className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center border border-input text-muted-foreground transition-colors hover:border-[var(--danger)] hover:text-[var(--danger)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="col-span-2">
                      <SelectField
                        label="Форма отверстия"
                        value={opening.shape}
                        onChange={(value) => updateOpening(opening.id, { shape: value as OpeningInput["shape"] })}
                      >
                        <option value="rectangular">Прямоугольное</option>
                        <option value="circular">Круглое</option>
                      </SelectField>
                    </div>
                    <NumberField label="Центр X₀" value={opening.x} unit="мм" onChange={(value) => updateOpening(opening.id, { x: value })} />
                    <NumberField label="Центр Y₀" value={opening.y} unit="мм" onChange={(value) => updateOpening(opening.id, { y: value })} />
                    {opening.shape === "circular" ? (
                      <div className="col-span-2">
                        <NumberField label="Диаметр d₀" value={opening.diameter} unit="мм" onChange={(value) => updateOpening(opening.id, { diameter: value })} />
                      </div>
                    ) : (
                      <>
                        <NumberField label="Размер по X" value={opening.width} unit="мм" onChange={(value) => updateOpening(opening.id, { width: value })} />
                        <NumberField label="Размер по Y" value={opening.height} unit="мм" onChange={(value) => updateOpening(opening.id, { height: value })} />
                      </>
                    )}
                  </div>
                  <p className={cn(
                    "mt-3 border-l-2 px-3 py-2 text-xs leading-5",
                    !evaluation?.isDimensionValid || evaluation.overlapsLoadArea
                      ? "border-[var(--danger)] bg-[var(--danger-soft)] text-foreground"
                      : evaluation.considered
                        ? "border-primary bg-[var(--primary-soft)] text-foreground"
                        : "border-border bg-muted text-muted-foreground",
                  )}>
                    {status}
                  </p>
                </div>
              );
            })}
          </div>

          <button
            type="button"
            disabled={input.openings.length >= 8}
            onClick={() => set("openings", [...input.openings, createOpening(input.openings.length)])}
            className="mt-4 flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 border border-dashed border-primary px-3 text-sm font-medium text-primary transition-colors hover:bg-[var(--primary-soft)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Plus className="h-4 w-4" aria-hidden="true" /> Добавить отверстие
          </button>
          <p className="mt-3 text-xs leading-5 text-muted-foreground">
            Если минимальное расстояние от края или угла площадки до отверстия s &lt; 6h, часть контура между двумя касательными из её центра не учитывается. При s ≥ 6h отверстие не влияет на расчёт.
          </p>
          {result.removedLength > 0 ? (
            <p className="mt-3 font-mono text-xs text-foreground">
              Исключено всего: Δu = {formatNumber(result.removedLength, 1)} мм; u = {formatNumber(result.u0, 1)} − {formatNumber(result.removedLength, 1)} = {formatNumber(result.u, 1)} мм.
            </p>
          ) : null}
        </FormSection>

        <FormSection title="Бетон" description="Rbt можно скорректировать вручную; при выборе класса значение подставляется по таблице 6.8.">
          <div className="grid grid-cols-2 gap-4">
            <SelectField
              label="Класс бетона"
              value={input.concreteClass}
              onChange={(value) => {
                const concrete = CONCRETE_CLASSES.find((item) => item.id === value);
                onChange({ ...input, concreteClass: value, rbt: concrete?.rbt ?? input.rbt });
              }}
            >
              {CONCRETE_CLASSES.map((item) => <option key={item.id} value={item.id}>{item.id}</option>)}
            </SelectField>
            <NumberField label="Расчётное Rbt" value={stressToKgfCm2(input.rbt)} decimals={3} unit="кгс/см²" onChange={(value) => set("rbt", stressFromKgfCm2(value))} />
            <div className="col-span-2">
              <NumberField label="Коэффициент условий работы γbi" value={input.gammaB} onChange={(value) => set("gammaB", value)} hint="В расчёт принимается Rbt · γbi. При длительном действии нагрузки проверьте γb1 по п. 6.1.12." />
            </div>
          </div>
        </FormSection>

        <FormSection title="Усилия" description="Расчётные абсолютные значения, принятые для сочетания с наибольшим продавливающим воздействием.">
          <div className="grid grid-cols-2 gap-4">
            <div className="col-span-2">
              <NumberField label="Сосредоточенная сила F" value={forceToTf(input.force)} decimals={3} unit="тс" onChange={(value) => set("force", forceFromTf(value))} hint="За вычетом сил противоположного направления в пределах основания пирамиды продавливания." />
            </div>
            <NumberField label="Момент Mx" value={momentToTfm(input.momentX)} decimals={3} unit="тс·м" onChange={(value) => set("momentX", momentFromTfm(value))} />
            <NumberField label="Момент My" value={momentToTfm(input.momentY)} decimals={3} unit="тс·м" onChange={(value) => set("momentY", momentFromTfm(value))} />
          </div>
          <p className="mt-3 bg-muted p-3 text-xs leading-5 text-muted-foreground">
            Вводите моменты, уже учитываемые при продавливании. Если из статического расчёта задан Mloc, сюда вносится его половина; вторая половина проверяется по нормальным сечениям (п. 8.1.46).
          </p>
        </FormSection>

        <FormSection title="Поперечная арматура" description="Вертикальная, равномерно распределённая вдоль расчётного контура.">
          <div className="flex min-h-11 items-center justify-between gap-4">
            <label htmlFor="transverse-switch" className="cursor-pointer text-sm font-medium">Учитывать в расчёте</label>
            <Switch
              id="transverse-switch"
              checked={input.hasTransverse}
              onCheckedChange={(value) => set("hasTransverse", value)}
              className="cursor-pointer"
            />
          </div>
          {input.hasTransverse ? (
            <div className="mt-4 grid grid-cols-2 gap-4">
              <SelectField label="Класс арматуры" value={input.steelClass} onChange={(value) => set("steelClass", value)} hint={`Rsw = ${formatNumber(stressToKgfCm2(STEEL_CLASSES.find((item) => item.id === input.steelClass)?.rsw ?? 0), 0)} кгс/см²`}>
                {STEEL_CLASSES.map((item) => <option key={item.id} value={item.id}>{item.id}</option>)}
              </SelectField>
              <NumberField label="Диаметр стержня" value={input.barDiameter} unit="мм" onChange={(value) => set("barDiameter", value)} />
              <NumberField label="Число ветвей" value={input.legs} unit="шт." onChange={(value) => set("legs", value)} />
              <NumberField label="Шаг вдоль контура sw" value={input.spacing} unit="мм" onChange={(value) => set("spacing", value)} />
              <NumberField label="Шаг sr перпендикулярно" value={input.radialSpacing} unit="мм" onChange={(value) => set("radialSpacing", value)} />
              <NumberField label="Первый ряд от площадки" value={input.firstRow} unit="мм" onChange={(value) => set("firstRow", value)} />
              <div className="col-span-2">
                <NumberField label="Ширина зоны армирования" value={input.zoneLength} unit="мм" onChange={(value) => set("zoneLength", value)} hint="От контура грузовой площадки до внешней границы арматуры; не менее 1,5h0." />
              </div>
            </div>
          ) : (
            <p className="mt-3 text-xs leading-5 text-muted-foreground">Расчёт выполняется по бетону по п. 8.1.47 и 8.1.49.</p>
          )}
        </FormSection>
      </div>
    </div>
  );
}
