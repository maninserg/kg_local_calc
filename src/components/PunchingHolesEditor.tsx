import { Plus, Trash2 } from 'lucide-react'
import './PunchingHolesEditor.css'
import { MAX_PUNCHING_HOLES } from '../lib/punching-holes'
import { createPunchingHoleDraft } from '../lib/punching-hole-drafts'
import type { PunchingHoleDraft } from '../lib/punching-hole-drafts'

type HoleFieldProps = {
  draft: PunchingHoleDraft
  field: 'x' | 'y' | 'width' | 'height' | 'diameter'
  label: string
  error?: string
  onChange: (value: string) => void
}

function HoleField({ draft, field, label, error, onChange }: HoleFieldProps) {
  const id = `${draft.id}-${field}`
  const errorId = `${id}-error`
  return (
    <div className="hole-field">
      <label htmlFor={id}>{label}</label>
      <div className={`hole-field__control ${error ? 'hole-field__control--error' : ''}`}>
        <input
          id={id}
          name={id}
          type="text"
          inputMode="decimal"
          autoComplete="off"
          value={draft[field]}
          onChange={(event) => onChange(event.target.value)}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? errorId : undefined}
        />
        <span aria-hidden="true">мм</span>
      </div>
      {error && <p className="hole-field__error" id={errorId} role="alert">{error}</p>}
    </div>
  )
}

type PunchingHolesEditorProps = {
  drafts: PunchingHoleDraft[]
  errors: Record<string, string>
  onChange: (drafts: PunchingHoleDraft[]) => void
}

export function PunchingHolesEditor({
  drafts,
  errors,
  onChange,
}: PunchingHolesEditorProps) {
  const updateDraft = (
    id: string,
    patch: Partial<Omit<PunchingHoleDraft, 'id'>>,
  ) => onChange(drafts.map((draft) => draft.id === id ? { ...draft, ...patch } : draft))

  return (
    <section className="holes-editor" aria-labelledby="holes-editor-title">
      <div className="holes-editor__heading">
        <div>
          <p className="technical-label">Раздел A4 · рис. 4.8</p>
          <h3 id="holes-editor-title">Отверстия в плите</h3>
        </div>
        <span>{drafts.length} / {MAX_PUNCHING_HOLES}</span>
      </div>
      <p className="holes-editor__intro">
        Координаты X и Y задаются от центра тяжести грузовой площадки.
        Зазор измеряется между гранями площадки и отверстия. При gap &lt; 6h
        часть контура между касательными исключается; при gap = 6h — нет.
      </p>

      {drafts.length === 0 ? (
        <p className="holes-editor__empty">
          Отверстия не заданы — используется сплошной расчётный контур.
        </p>
      ) : (
        <div className="holes-editor__list">
          {drafts.map((draft, index) => (
            <fieldset className="hole-draft" key={draft.id}>
              <legend>Отверстие {index + 1}</legend>
              <div className="hole-draft__topline">
                <label htmlFor={`${draft.id}-shape`}>Форма</label>
                <select
                  id={`${draft.id}-shape`}
                  value={draft.shape}
                  onChange={(event) => updateDraft(draft.id, {
                    shape: event.target.value as PunchingHoleDraft['shape'],
                  })}
                >
                  <option value="rectangle">Прямоугольное</option>
                  <option value="circle">Круглое</option>
                </select>
                <button
                  className="hole-draft__remove"
                  type="button"
                  onClick={() => onChange(drafts.filter((item) => item.id !== draft.id))}
                  aria-label={`Удалить отверстие ${index + 1}`}
                  title={`Удалить отверстие ${index + 1}`}
                >
                  <Trash2 size={17} aria-hidden="true" />
                  <span>Удалить</span>
                </button>
              </div>
              <div className="hole-draft__grid">
                <HoleField
                  draft={draft}
                  field="x"
                  label="Центр X"
                  error={errors[`${draft.id}:x`]}
                  onChange={(x) => updateDraft(draft.id, { x })}
                />
                <HoleField
                  draft={draft}
                  field="y"
                  label="Центр Y"
                  error={errors[`${draft.id}:y`]}
                  onChange={(y) => updateDraft(draft.id, { y })}
                />
                {draft.shape === 'circle' ? (
                  <HoleField
                    draft={draft}
                    field="diameter"
                    label="Диаметр"
                    error={errors[`${draft.id}:diameter`]}
                    onChange={(diameter) => updateDraft(draft.id, { diameter })}
                  />
                ) : (
                  <>
                    <HoleField
                      draft={draft}
                      field="width"
                      label="Ширина по X"
                      error={errors[`${draft.id}:width`]}
                      onChange={(width) => updateDraft(draft.id, { width })}
                    />
                    <HoleField
                      draft={draft}
                      field="height"
                      label="Высота по Y"
                      error={errors[`${draft.id}:height`]}
                      onChange={(height) => updateDraft(draft.id, { height })}
                    />
                  </>
                )}
              </div>
            </fieldset>
          ))}
        </div>
      )}

      <button
        className="button button--outline holes-editor__add"
        type="button"
        onClick={() => onChange([...drafts, createPunchingHoleDraft()])}
        disabled={drafts.length >= MAX_PUNCHING_HOLES}
      >
        <Plus size={17} aria-hidden="true" />
        {drafts.length >= MAX_PUNCHING_HOLES ? 'Добавлено максимум отверстий' : 'Добавить отверстие'}
      </button>
    </section>
  )
}
