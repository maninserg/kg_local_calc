import { Plus, Trash2 } from 'lucide-react'
import './FloorTypesEditor.css'
import {
  createFloorDraft,
  createFloorLayerDraft,
  MAX_FLOOR_LAYERS,
  MAX_FLOOR_TYPES,
} from '../lib/floor-drafts'
import type { FloorLayerDraft, FloorTypeDraft } from '../lib/floor-drafts'

type FloorTypesEditorProps = {
  drafts: FloorTypeDraft[]
  activeFloorId: string
  errors: Record<string, string>
  onChange: (drafts: FloorTypeDraft[]) => void
  onActiveChange: (id: string) => void
}

type LayerFieldProps = {
  layer: FloorLayerDraft
  field: 'thickness' | 'density'
  label: string
  unit: string
  error?: string
  onChange: (value: string) => void
}

function LayerNumberField({ layer, field, label, unit, error, onChange }: LayerFieldProps) {
  const id = `${layer.id}-${field}`
  const errorId = `${id}-error`
  return (
    <div className="floor-layer-field">
      <label htmlFor={id}>{label}<span>{unit}</span></label>
      <input
        id={id}
        name={id}
        type="text"
        inputMode="decimal"
        autoComplete="off"
        value={layer[field]}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? errorId : undefined}
      />
      {error && <p id={errorId} role="alert">{error}</p>}
    </div>
  )
}

export function FloorTypesEditor({
  drafts,
  activeFloorId,
  errors,
  onChange,
  onActiveChange,
}: FloorTypesEditorProps) {
  const activeFloor = drafts.find((floor) => floor.id === activeFloorId) ?? drafts[0]

  const updateActiveFloor = (patch: Partial<Omit<FloorTypeDraft, 'id'>>) => {
    if (!activeFloor) return
    onChange(drafts.map((floor) => floor.id === activeFloor.id ? { ...floor, ...patch } : floor))
  }

  const updateLayer = (layerId: string, patch: Partial<Omit<FloorLayerDraft, 'id'>>) => {
    if (!activeFloor) return
    updateActiveFloor({
      layers: activeFloor.layers.map((layer) => layer.id === layerId ? { ...layer, ...patch } : layer),
    })
  }

  const removeActiveFloor = () => {
    if (!activeFloor || drafts.length <= 1) return
    const remaining = drafts.filter((floor) => floor.id !== activeFloor.id)
    onChange(remaining)
    onActiveChange(remaining[0].id)
  }

  const addFloor = () => {
    const floor = createFloorDraft(drafts.length + 1)
    onChange([...drafts, floor])
    onActiveChange(floor.id)
  }

  const hasFloorError = (floor: FloorTypeDraft) => {
    const ids = [floor.id, ...floor.layers.map((layer) => layer.id)]
    return Object.keys(errors).some((key) => ids.some((id) => key.startsWith(`${id}:`)))
  }

  return (
    <section className="floor-editor" aria-labelledby="floor-editor-title">
      <div className="floor-editor__heading">
        <div>
          <p className="technical-label">Пункты 7.1–7.2 · таблица 7.1</p>
          <h3 id="floor-editor-title">Составы полов</h3>
        </div>
        <span>{drafts.length} / {MAX_FLOOR_TYPES}</span>
      </div>
      <p className="floor-editor__intro">
        Создайте варианты конструкции пола. В итоговую нагрузку входят слои только выбранного типа;
        каждый слой задаётся толщиной, плотностью и коэффициентом надёжности.
      </p>

      <div className="floor-editor__selector">
        <label htmlFor="active-floor-type">Тип пола для расчёта</label>
        <select
          id="active-floor-type"
          value={activeFloor?.id ?? ''}
          onChange={(event) => onActiveChange(event.target.value)}
        >
          {drafts.map((floor, index) => (
            <option value={floor.id} key={floor.id}>
              {index + 1}. {floor.name || 'Без названия'}{hasFloorError(floor) ? ' — проверьте данные' : ''}
            </option>
          ))}
        </select>
      </div>

      {activeFloor && (
        <div className="floor-editor__active">
          <div className="floor-editor__name-row">
            <div>
              <label htmlFor={`${activeFloor.id}-name`}>Название типа пола</label>
              <input
                id={`${activeFloor.id}-name`}
                value={activeFloor.name}
                maxLength={80}
                onChange={(event) => updateActiveFloor({ name: event.target.value })}
                aria-invalid={Boolean(errors[`${activeFloor.id}:name`])}
              />
              {errors[`${activeFloor.id}:name`] && <p role="alert">{errors[`${activeFloor.id}:name`]}</p>}
            </div>
            <button
              type="button"
              className="floor-editor__remove"
              onClick={removeActiveFloor}
              disabled={drafts.length <= 1}
              aria-label={`Удалить тип пола ${activeFloor.name}`}
              title="Удалить тип пола"
            >
              <Trash2 size={17} aria-hidden="true" />
              <span>Удалить тип</span>
            </button>
          </div>

          <div className="floor-layers">
            {activeFloor.layers.length === 0 && (
              <p className="floor-layers__empty">Слои не заданы. Добавьте первый слой конструкции.</p>
            )}
            {activeFloor.layers.map((layer, index) => (
              <fieldset className="floor-layer" key={layer.id}>
                <legend>Слой {index + 1}</legend>
                <button
                  type="button"
                  className="floor-layer__remove"
                  onClick={() => updateActiveFloor({
                    layers: activeFloor.layers.filter((item) => item.id !== layer.id),
                  })}
                  aria-label={`Удалить слой ${index + 1}`}
                  title={`Удалить слой ${index + 1}`}
                >
                  <Trash2 size={16} aria-hidden="true" />
                </button>
                <div className="floor-layer__name">
                  <label htmlFor={`${layer.id}-name`}>Материал / наименование</label>
                  <input
                    id={`${layer.id}-name`}
                    value={layer.name}
                    maxLength={80}
                    onChange={(event) => updateLayer(layer.id, { name: event.target.value })}
                    aria-invalid={Boolean(errors[`${layer.id}:name`])}
                  />
                  {errors[`${layer.id}:name`] && <p role="alert">{errors[`${layer.id}:name`]}</p>}
                </div>
                <div className="floor-layer__numbers">
                  <LayerNumberField
                    layer={layer} field="thickness" label="Толщина" unit="мм"
                    error={errors[`${layer.id}:thickness`]}
                    onChange={(thickness) => updateLayer(layer.id, { thickness })}
                  />
                  <LayerNumberField
                    layer={layer} field="density" label="Плотность" unit="кг/м³"
                    error={errors[`${layer.id}:density`]}
                    onChange={(density) => updateLayer(layer.id, { density })}
                  />
                  <div className="floor-layer-field">
                    <label htmlFor={`${layer.id}-gamma`}>Коэффициент<span>γf</span></label>
                    <select
                      id={`${layer.id}-gamma`}
                      value={layer.gamma}
                      onChange={(event) => updateLayer(layer.id, { gamma: event.target.value })}
                    >
                      <option value="1.05">1,05</option>
                      <option value="1.1">1,10</option>
                      <option value="1.2">1,20</option>
                      <option value="1.3">1,30</option>
                    </select>
                  </div>
                </div>
              </fieldset>
            ))}
          </div>

          <button
            className="button button--text floor-editor__add-layer"
            type="button"
            onClick={() => updateActiveFloor({ layers: [...activeFloor.layers, createFloorLayerDraft()] })}
            disabled={activeFloor.layers.length >= MAX_FLOOR_LAYERS}
          >
            <Plus size={16} aria-hidden="true" />
            {activeFloor.layers.length >= MAX_FLOOR_LAYERS ? 'Максимум слоёв' : 'Добавить слой'}
          </button>
        </div>
      )}

      <button
        className="button button--outline floor-editor__add-floor"
        type="button"
        onClick={addFloor}
        disabled={drafts.length >= MAX_FLOOR_TYPES}
      >
        <Plus size={17} aria-hidden="true" />
        {drafts.length >= MAX_FLOOR_TYPES ? 'Добавлено максимум типов' : 'Добавить тип пола'}
      </button>
    </section>
  )
}
