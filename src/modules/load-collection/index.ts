import type {
  CalculationModule,
  CalculationResult,
  LoadGroupId,
  LoadTable,
  LoadTableRow,
  ModuleCalculationContext,
  ModuleInput,
} from '../types'
import { DEFAULT_ACTIVE_FLOOR_ID, DEFAULT_FLOOR_TYPES } from '../../lib/floor-drafts'

export const KPA_TO_KGF_M2 = 1 / 0.00980665

const numberFormat = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 2 })
const totalFormat = new Intl.NumberFormat('ru-RU', {
  minimumFractionDigits: 3,
  maximumFractionDigits: 3,
})
const gammaFormat = new Intl.NumberFormat('ru-RU', { maximumFractionDigits: 3 })

export const formatLoad = (value: number) => numberFormat.format(value)
export const formatGamma = (value: number) => gammaFormat.format(value)

const gammaOptions = [
  { value: 1.05, label: '1,05 — металлические конструкции / оборудование' },
  { value: 1.1, label: '1,10 — бетонные, ж/б, каменные, деревянные' },
  { value: 1.2, label: '1,20 — заводские слои / материалы' },
  { value: 1.3, label: '1,30 — слои на строительной площадке' },
]

type Occupancy = {
  value: number
  position: string
  label: string
  fullKpa: number
  longFactor: number
}

export const OCCUPANCY_LOADS: Occupancy[] = [
  { value: 1, position: '1', label: 'Квартиры, жилые комнаты, палаты, террасы', fullKpa: 1.5, longFactor: 0.35 },
  { value: 2, position: '2', label: 'Офисы, классные и бытовые помещения', fullKpa: 2, longFactor: 0.35 },
  { value: 3, position: '3', label: 'Кабинеты, лаборатории, технические этажи, подвалы', fullKpa: 2, longFactor: 0.35 },
  { value: 41, position: '4а', label: 'Читальные залы', fullKpa: 2, longFactor: 0.35 },
  { value: 42, position: '4б', label: 'Обеденные залы, кафе, рестораны, столовые', fullKpa: 3, longFactor: 0.35 },
  { value: 43, position: '4в', label: 'Залы собраний, зрительные, спортивные, фитнес', fullKpa: 4, longFactor: 0.35 },
  { value: 44, position: '4г', label: 'Торговые, выставочные и экспозиционные залы', fullKpa: 4, longFactor: 0.35 },
  { value: 5, position: '5', label: 'Книгохранилища и архивы', fullKpa: 5, longFactor: 1 },
  { value: 6, position: '6', label: 'Сцены зрелищных предприятий', fullKpa: 5, longFactor: 0.35 },
  { value: 71, position: '7а', label: 'Трибуны с закреплёнными сиденьями', fullKpa: 4, longFactor: 0.35 },
  { value: 72, position: '7б', label: 'Трибуны для стоящих зрителей', fullKpa: 5, longFactor: 0.35 },
  { value: 8, position: '8', label: 'Чердачные помещения', fullKpa: 0.7, longFactor: 1 },
  { value: 91, position: '9а', label: 'Покрытия с возможным скоплением людей', fullKpa: 4, longFactor: 0.35 },
  { value: 92, position: '9б', label: 'Покрытия, используемые для отдыха', fullKpa: 1.5, longFactor: 0.35 },
  { value: 93, position: '9в', label: 'Прочие участки покрытий', fullKpa: 0.7, longFactor: 1 },
  { value: 101, position: '10а', label: 'Балконы: полоса 0,8 м вдоль ограждения', fullKpa: 4, longFactor: 0.35 },
  { value: 102, position: '10б', label: 'Балконы: сплошная равномерная нагрузка', fullKpa: 2, longFactor: 0.35 },
  { value: 11, position: '11', label: 'Участки обслуживания и ремонта оборудования', fullKpa: 1.5, longFactor: 1 },
  { value: 121, position: '12а', label: 'Коридоры и лестницы, примыкающие к поз. 1–3', fullKpa: 3, longFactor: 0.35 },
  { value: 122, position: '12б', label: 'Коридоры и лестницы, примыкающие к поз. 4–6 и 11', fullKpa: 4, longFactor: 0.35 },
  { value: 123, position: '12в', label: 'Коридоры и лестницы, примыкающие к поз. 7', fullKpa: 5, longFactor: 0.35 },
  { value: 13, position: '13', label: 'Перроны вокзалов', fullKpa: 4, longFactor: 0.35 },
  { value: 141, position: '14а', label: 'Помещения для мелкого скота', fullKpa: 2, longFactor: 0.35 },
  { value: 142, position: '14б', label: 'Помещения для крупного скота', fullKpa: 5, longFactor: 0.35 },
]

const makeTable = (id: LoadGroupId, title: string, rows: LoadTableRow[]): LoadTable => {
  const totalNormative = rows.reduce((sum, row) => sum + row.normative, 0)
  const totalDesign = rows.reduce((sum, row) => sum + row.design, 0)
  return {
    id,
    title,
    rows,
    totalNormative,
    totalDesign,
    averageGamma: totalNormative > 0 ? totalDesign / totalNormative : null,
  }
}

export function calculateLoadCollection(
  input: ModuleInput,
  context: ModuleCalculationContext = {},
): CalculationResult {
  const occupancy = OCCUPANCY_LOADS.find((item) => item.value === input.occupancy)
  if (!occupancy) throw new Error('Выберите помещение по таблице 8.3 СП 20.13330.2016.')

  const floors = context.floors ?? DEFAULT_FLOOR_TYPES
  const activeFloorId = context.activeFloorId ?? DEFAULT_ACTIVE_FLOOR_ID
  const activeFloor = floors.find((floor) => floor.id === activeFloorId)
  if (!activeFloor) throw new Error('Выберите тип пола для расчёта.')

  const floorTypes = floors.map((floor) => ({
    ...floor,
    layers: floor.layers.map((layer) => {
      const normative = layer.thickness * layer.density / 1000
      return { ...layer, normative, design: normative * layer.gamma }
    }),
  }))
  const calculatedActiveFloor = floorTypes.find((floor) => floor.id === activeFloorId)!

  const permanentRows: LoadTableRow[] = []
  if (input.slabInclude === 1) {
    const normative = input.slabThickness * input.slabDensity / 1000
    permanentRows.push({
      id: 'slab-self-weight',
      name: `Собственный вес плиты: ${formatLoad(input.slabThickness)} мм × ${formatLoad(input.slabDensity)} кг/м³`,
      normative,
      gamma: input.slabGamma,
      design: normative * input.slabGamma,
    })
  }
  calculatedActiveFloor.layers.forEach((layer) => {
    permanentRows.push({
      id: layer.id,
      name: layer.name,
      normative: layer.normative,
      gamma: layer.gamma,
      design: layer.design,
    })
  })

  const fullLiveLoad = occupancy.fullKpa * KPA_TO_KGF_M2
  const longLiveLoad = fullLiveLoad * occupancy.longFactor
  const shortLiveLoad = fullLiveLoad - longLiveLoad
  const liveGamma = occupancy.fullKpa < 2 ? 1.3 : 1.2

  const longRows: LoadTableRow[] = []
  if (input.partitionsInclude === 1) {
    const minimumPartitionLoad = 0.5 * KPA_TO_KGF_M2
    if (input.partitionsLoad < minimumPartitionLoad - 1e-8) {
      throw new Error('Нагрузка от перегородок должна быть не менее 0,5 кПа (50,99 кгс/м²) по п. 8.2.2.')
    }
    longRows.push({
      id: 'partitions',
      name: 'Временные перегородки, равномерно распределённые',
      normative: input.partitionsLoad,
      gamma: input.partitionsGamma,
      design: input.partitionsLoad * input.partitionsGamma,
    })
  }
  if (longLiveLoad > 1e-9) {
    longRows.push({
      id: 'live-long',
      name: `Пониженная полезная нагрузка, поз. ${occupancy.position} табл. 8.3`,
      normative: longLiveLoad,
      gamma: liveGamma,
      design: longLiveLoad * liveGamma,
    })
  }

  const shortRows: LoadTableRow[] = shortLiveLoad > 1e-9 ? [{
    id: 'live-short',
    name: `Полезная нагрузка за вычетом длительной части, поз. ${occupancy.position}`,
    normative: shortLiveLoad,
    gamma: liveGamma,
    design: shortLiveLoad * liveGamma,
  }] : []

  const tables = [
    makeTable('permanent', 'Постоянные нагрузки', permanentRows),
    makeTable('long-term', 'Длительные нагрузки', longRows),
    makeTable('short-term', 'Кратковременные нагрузки', shortRows),
  ]
  const totalNormative = tables.reduce((sum, table) => sum + table.totalNormative, 0)
  const totalDesign = tables.reduce((sum, table) => sum + table.totalDesign, 0)
  const averageGamma = totalNormative > 0 ? totalDesign / totalNormative : null

  return {
    title: 'Сбор нагрузок на 1 м² перекрытия',
    summary: `${activeFloor.name}. ${occupancy.label}. Расчётная сумма: ${totalFormat.format(totalDesign / 1000)} тс/м².`,
    items: [
      {
        label: 'Суммарная нормативная нагрузка',
        symbol: 'qн',
        value: totalFormat.format(totalNormative / 1000),
        unit: 'тс/м²',
        formula: 'qн = Σqн,i',
      },
      {
        label: 'Суммарная расчётная нагрузка',
        symbol: 'qр',
        value: totalFormat.format(totalDesign / 1000),
        unit: 'тс/м²',
        formula: 'qр = Σ(qн,i · γf,i)',
      },
      {
        label: 'Средний коэффициент надёжности',
        symbol: 'γf,ср',
        value: averageGamma === null ? '—' : formatGamma(averageGamma),
        unit: '—',
        formula: 'γf,ср = Σqр / Σqн',
      },
    ],
    loadReport: {
      activeFloorId: activeFloor.id,
      activeFloorName: activeFloor.name,
      occupancyLabel: `Поз. ${occupancy.position}: ${occupancy.label}`,
      fullLiveLoad,
      longLiveLoad,
      shortLiveLoad,
      liveGamma,
      floorTypes,
      tables,
      totalNormative,
      totalDesign,
      averageGamma,
    },
    notes: [
      'Расчётные значения определены для предельных состояний 1-й группы: qр = qн · γf. Для 2-й группы по п. 4.2 коэффициенты γf принимаются равными 1,0, если иное не установлено нормами.',
      'Полезная нагрузка разделена без двойного счёта: длительная часть — по п. 8.2.3; кратковременная часть равна полной нормативной нагрузке минус длительная.',
      'Средний коэффициент надёжности является взвешенным: отношение суммы расчётных нагрузок к сумме нормативных, а не среднее арифметическое коэффициентов строк.',
      'Снижение полезной нагрузки по грузовой площади и числу перекрытий (пп. 8.2.4–8.2.5), сосредоточенные нагрузки (п. 8.3), оборудование и особые воздействия модулем не учитываются.',
    ],
  }
}

export const loadCollectionModule: CalculationModule = {
  id: 'load-collection',
  code: 'СН–001',
  title: 'Нагрузки на плиты перекрытия',
  description: 'Собственный вес плиты, несколько составов полов, перегородки и полезная нагрузка с группировкой по продолжительности действия.',
  category: 'Сбор нагрузок',
  basis: 'СП 20.13330.2016 · пп. 4.2, 5.3–5.5, 7.1–7.2, 8.2.1–8.2.3 · таблицы 7.1 и 8.3',
  fields: [
    {
      id: 'slabInclude', label: 'Учитывать собственный вес плиты', unit: '—', defaultValue: 1,
      type: 'select', options: [{ value: 1, label: 'Да' }, { value: 0, label: 'Нет' }],
    },
    {
      id: 'slabThickness', label: 'Толщина плиты', symbol: 'h', unit: 'мм', defaultValue: 200,
      min: 1, max: 2000, step: 10, visibleIf: { fieldId: 'slabInclude', value: 1 },
    },
    {
      id: 'slabDensity', label: 'Плотность железобетона', symbol: 'ρ', unit: 'кг/м³', defaultValue: 2500,
      min: 1, max: 30_000, step: 50, visibleIf: { fieldId: 'slabInclude', value: 1 },
      hint: 'Нормативный вес определяется по проектным размерам и плотности материала (п. 7.1).',
    },
    {
      id: 'slabGamma', label: 'Коэффициент надёжности для плиты', symbol: 'γf', unit: '—', defaultValue: 1.1,
      type: 'select', options: gammaOptions, visibleIf: { fieldId: 'slabInclude', value: 1 },
    },
    {
      id: 'partitionsInclude', label: 'Учитывать временные перегородки', unit: '—', defaultValue: 1,
      type: 'select', options: [{ value: 1, label: 'Да' }, { value: 0, label: 'Нет' }],
      hint: 'Относятся к длительным нагрузкам по п. 5.4а.',
    },
    {
      id: 'partitionsLoad', label: 'Нормативный вес перегородок', symbol: 'qн,пер', unit: 'кгс/м²', defaultValue: 51,
      min: 50.99, max: 10_000, step: 1, visibleIf: { fieldId: 'partitionsInclude', value: 1 },
      hint: 'Не менее 0,5 кПа = 50,99 кгс/м² по п. 8.2.2.',
    },
    {
      id: 'partitionsGamma', label: 'Коэффициент надёжности для перегородок', symbol: 'γf', unit: '—', defaultValue: 1.3,
      type: 'select', options: gammaOptions, visibleIf: { fieldId: 'partitionsInclude', value: 1 },
      hint: 'Выбирается по конструкции и условиям изготовления перегородок (п. 7.2).',
    },
    {
      id: 'occupancy', label: 'Полезная нагрузка: помещение', unit: 'табл. 8.3', defaultValue: 1,
      type: 'select', options: OCCUPANCY_LOADS.map((item) => ({
        value: item.value,
        label: `${item.position} — ${item.label} · ${String(item.fullKpa).replace('.', ',')} кПа`,
      })),
      hint: 'Полная и пониженная нагрузки определяются автоматически по пп. 8.2.1–8.2.3.',
    },
  ],
  calculate: (input) => calculateLoadCollection(input),
  calculateWithContext: calculateLoadCollection,
}
