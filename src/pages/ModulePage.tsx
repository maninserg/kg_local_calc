import { useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { ArrowLeft, Download, FileText, RotateCcw } from 'lucide-react'
import { Link, useParams } from 'react-router'
import { FloorTypesEditor } from '../components/FloorTypesEditor'
import { LoadCollectionTables } from '../components/LoadCollectionTables'
import { PunchingHoleSection } from '../components/PunchingHoleSection'
import { PunchingHolesEditor } from '../components/PunchingHolesEditor'
import { punchingHoleDraftsToInput } from '../lib/punching-hole-drafts'
import type { PunchingHoleDraft } from '../lib/punching-hole-drafts'
import { PunchingPlan } from '../components/PunchingPlan'
import { downloadCalculationPdf } from '../lib/pdf'
import {
  createDefaultFloorDrafts,
  DEFAULT_ACTIVE_FLOOR_ID,
  floorDraftsToInput,
} from '../lib/floor-drafts'
import type { FloorTypeDraft } from '../lib/floor-drafts'
import { getModuleById } from '../modules/registry'
import type {
  CalculationModule,
  CalculationResult,
  ModuleCalculationContext,
  ModuleInput,
} from '../modules/types'

type CompletedCalculation = {
  input: ModuleInput
  result: CalculationResult
}

function getVisibleFields(
  module: CalculationModule,
  values: Record<string, string>,
) {
  return module.fields.filter((field) => {
    if (!field.visibleIf) return true
    const expected = field.visibleIf.value
    const actual = Number(values[field.visibleIf.fieldId])
    return Array.isArray(expected)
      ? expected.includes(actual)
      : actual === expected
  })
}

function evaluateCalculation(
  module: CalculationModule,
  values: Record<string, string>,
  holeDrafts: PunchingHoleDraft[],
  floorDrafts: FloorTypeDraft[],
  activeFloorId: string,
) {
  const errors: Record<string, string> = {}
  const input: ModuleInput = {}
  const calculationContext: ModuleCalculationContext = {}

  for (const field of getVisibleFields(module, values)) {
    const raw = values[field.id]?.trim() ?? ''
    const value = Number(raw.replace(',', '.'))

    if (!raw || !Number.isFinite(value)) {
      errors[field.id] = 'Введите числовое значение.'
      continue
    }
    if (
      field.type === 'select' &&
      !field.options?.some((option) => option.value === value)
    ) {
      errors[field.id] = 'Выберите значение из списка.'
      continue
    }
    if (field.min !== undefined && value < field.min) {
      errors[field.id] = `Значение должно быть не меньше ${field.min}.`
      continue
    }
    if (field.max !== undefined && value > field.max) {
      errors[field.id] = `Значение должно быть не больше ${field.max}.`
      continue
    }
    input[field.id] = value
  }

  if (module.id === 'slab-punching') {
    const holeData = punchingHoleDraftsToInput(holeDrafts)
    Object.assign(input, holeData.input)
    Object.assign(errors, holeData.errors)
  }

  if (module.id === 'load-collection') {
    const floorData = floorDraftsToInput(floorDrafts)
    Object.assign(errors, floorData.errors)
    calculationContext.floors = floorData.floors
    calculationContext.activeFloorId = activeFloorId
    if (!floorData.floors.some((floor) => floor.id === activeFloorId)) {
      errors['floors:active'] = 'Выберите тип пола для расчёта.'
    }
  }

  if (Object.keys(errors).length > 0) {
    return { completed: null, errors, calculationError: '' }
  }

  try {
    const completed: CompletedCalculation = {
      input,
      result: module.calculateWithContext
        ? module.calculateWithContext(input, calculationContext)
        : module.calculate(input),
    }
    return { completed, errors, calculationError: '' }
  } catch (error) {
    return {
      completed: null,
      errors,
      calculationError:
        error instanceof Error
          ? error.message
          : 'Не удалось выполнить расчёт. Проверьте исходные данные.',
    }
  }
}

function ModuleWorkspace({ module }: { module: CalculationModule }) {
  const initialValues = useMemo(
    () =>
      Object.fromEntries(
        module.fields.map((field) => [field.id, String(field.defaultValue)]),
      ),
    [module],
  )
  const [values, setValues] = useState<Record<string, string>>(initialValues)
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState('')
  const [holeDrafts, setHoleDrafts] = useState<PunchingHoleDraft[]>([])
  const [floorDrafts, setFloorDrafts] = useState<FloorTypeDraft[]>(createDefaultFloorDrafts)
  const [activeFloorId, setActiveFloorId] = useState(DEFAULT_ACTIVE_FLOOR_ID)
  const isPunchingModule = module.id === 'slab-punching'
  const isLoadCollectionModule = module.id === 'load-collection'
  const visibleFields = getVisibleFields(module, values)
  const { completed, errors, calculationError } = useMemo(
    () => evaluateCalculation(module, values, holeDrafts, floorDrafts, activeFloorId),
    [module, values, holeDrafts, floorDrafts, activeFloorId],
  )

  const handleChange = (fieldId: string, value: string) => {
    setValues((current) => ({ ...current, [fieldId]: value }))
    setExportError('')
  }

  const handleHolesChange = (drafts: PunchingHoleDraft[]) => {
    setHoleDrafts(drafts)
    setExportError('')
  }

  const handleFloorsChange = (drafts: FloorTypeDraft[]) => {
    setFloorDrafts(drafts)
    setExportError('')
  }

  const handleActiveFloorChange = (id: string) => {
    setActiveFloorId(id)
    setExportError('')
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
  }

  const handleReset = () => {
    setValues(initialValues)
    setExportError('')
    setHoleDrafts([])
    setFloorDrafts(createDefaultFloorDrafts())
    setActiveFloorId(DEFAULT_ACTIVE_FLOOR_ID)
  }

  const handlePdf = async () => {
    if (!completed || exporting) return
    setExporting(true)
    setExportError('')
    try {
      await downloadCalculationPdf(module, completed.input, completed.result)
    } catch (error) {
      setExportError(
        error instanceof Error
          ? `Не удалось сформировать PDF: ${error.message}`
          : 'Не удалось сформировать PDF. Повторите попытку.',
      )
    } finally {
      setExporting(false)
    }
  }

  return (
    <div className="workspace">
      <nav className="workspace-nav" aria-label="Навигация по модулю">
        <Link to="/" className="back-link">
          <ArrowLeft size={17} aria-hidden="true" />
          Все модули
        </Link>
        <span>{module.code}</span>
      </nav>

      <header className="workspace-heading">
        <p className="technical-label">{module.category}</p>
        <h1>{module.title}</h1>
        <p>{module.description}</p>
        <span className="basis-label">{module.basis}</span>
      </header>

      <div className="workspace-grid">
        <section className="input-panel" aria-labelledby="input-title">
          <div className="panel-heading">
            <p className="technical-label">Автоматический пересчёт</p>
            <h2 id="input-title">Исходные данные</h2>
          </div>

          <form onSubmit={handleSubmit} noValidate>
            <div className="fields-list">
              {visibleFields.map((field) => {
                const errorId = `${field.id}-error`
                const hintId = `${field.id}-hint`
                return (
                  <div className="field" key={field.id}>
                    <div className="field__label-row">
                      <label htmlFor={`field-${field.id}`}>
                        {field.label}
                        {field.symbol && <span>{field.symbol}</span>}
                      </label>
                      <span className="field__unit">{field.unit}</span>
                    </div>
                    <div
                      className={`input-control ${field.type === 'select' ? 'input-control--select' : ''} ${errors[field.id] ? 'input-control--error' : ''}`}
                    >
                      {field.type === 'select' ? (
                        <select
                          id={`field-${field.id}`}
                          name={field.id}
                          value={values[field.id]}
                          onChange={(event) => handleChange(field.id, event.target.value)}
                          aria-invalid={Boolean(errors[field.id])}
                          aria-describedby={`${field.hint ? hintId : ''}${errors[field.id] ? ` ${errorId}` : ''}`}
                        >
                          {field.options?.map((option) => (
                            <option key={option.value} value={option.value}>
                              {option.label}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <>
                          <input
                            id={`field-${field.id}`}
                            name={field.id}
                            type="text"
                            inputMode="decimal"
                            autoComplete="off"
                            value={values[field.id]}
                            onChange={(event) => handleChange(field.id, event.target.value)}
                            aria-invalid={Boolean(errors[field.id])}
                            aria-describedby={`${field.hint ? hintId : ''}${errors[field.id] ? ` ${errorId}` : ''}`}
                          />
                          <span aria-hidden="true">{field.unit}</span>
                        </>
                      )}
                    </div>
                    {field.hint && (
                      <p className="field__hint" id={hintId}>
                        {field.hint}
                      </p>
                    )}
                    {errors[field.id] && (
                      <p className="field__error" id={errorId} role="alert">
                        {errors[field.id]}
                      </p>
                    )}
                  </div>
                )
              })}
            </div>

            {isPunchingModule && (
              <PunchingHolesEditor
                drafts={holeDrafts}
                errors={errors}
                onChange={handleHolesChange}
              />
            )}

            {isLoadCollectionModule && (
              <FloorTypesEditor
                drafts={floorDrafts}
                activeFloorId={activeFloorId}
                errors={errors}
                onChange={handleFloorsChange}
                onActiveChange={handleActiveFloorChange}
              />
            )}

            {calculationError && (
              <p className="calculation-error" role="alert">
                {calculationError}
              </p>
            )}

            <div className="form-actions">
              <button
                className="button button--text"
                type="button"
                onClick={handleReset}
              >
                <RotateCcw size={16} aria-hidden="true" />
                Сбросить
              </button>
            </div>
          </form>
        </section>

        <section
          className="results-panel"
          id="calculation-results"
          aria-labelledby="results-title"
          aria-live="polite"
        >
          <div className="panel-heading panel-heading--results">
            <div>
              <p className="technical-label">Актуальный отчёт</p>
              <h2 id="results-title">Результаты</h2>
            </div>
            {completed && (
              <button
                className="button button--outline"
                type="button"
                onClick={handlePdf}
                disabled={exporting}
              >
                <Download size={16} aria-hidden="true" />
                {exporting ? 'Формируем…' : 'Скачать PDF'}
              </button>
            )}
          </div>

          {exportError && (
            <p className="export-error" role="alert">
              {exportError}
            </p>
          )}

          {!completed ? (
            <div className="empty-result">
              <FileText size={30} strokeWidth={1.4} aria-hidden="true" />
              <h3>Проверьте исходные данные</h3>
              <p>
                Отчёт обновляется автоматически. Исправьте отмеченные поля —
                расчёт появится здесь сразу после ввода корректных значений.
              </p>
            </div>
          ) : (
            <div className="result-content">
              <div className="result-summary">
                <span className="result-status">Обновлено автоматически</span>
                <h3>{completed.result.title}</h3>
                <p>{completed.result.summary}</p>
              </div>

              {completed.result.diagram?.kind === 'punching-plan' && (
                <>
                  <PunchingPlan diagram={completed.result.diagram} />
                  <PunchingHoleSection diagram={completed.result.diagram} />
                </>
              )}

              {completed.result.loadReport && (
                <LoadCollectionTables report={completed.result.loadReport} />
              )}

              <dl className="result-list">
                {completed.result.items.map((item) => (
                  <div className="result-item" key={`${item.symbol}-${item.label}`}>
                    <dt>
                      <span>{item.label}</span>
                      {item.formula && <small>{item.formula}</small>}
                    </dt>
                    <dd>
                      {item.symbol && <span className="result-item__symbol">{item.symbol}</span>}
                      <strong>{item.value}</strong>
                      {item.unit && <span className="result-item__unit">{item.unit}</span>}
                    </dd>
                  </div>
                ))}
              </dl>

              {completed.result.notes && (
                <div className="result-notes">
                  <h4>Примечания</h4>
                  <ul>
                    {completed.result.notes.map((note) => (
                      <li key={note}>{note}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}

export default function ModulePage() {
  const { moduleId } = useParams()
  const module = getModuleById(moduleId)

  if (!module) {
    return (
      <section className="not-found">
        <p className="technical-label">Модуль не найден</p>
        <h1>Такого расчёта пока нет</h1>
        <p>Вернитесь на главную страницу и выберите доступный модуль.</p>
        <Link className="button button--primary" to="/">
          Все модули
        </Link>
      </section>
    )
  }

  return <ModuleWorkspace key={module.id} module={module} />
}
