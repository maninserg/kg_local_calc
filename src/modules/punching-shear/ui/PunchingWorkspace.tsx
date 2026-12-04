import { useMemo, useState } from 'react'
import { ArrowLeft, FilePlus2, Printer } from 'lucide-react'
import { Link } from 'react-router'
import { calculatePunching, DEFAULT_CALCULATION_INPUT, type CalculationInput } from '../engine/punching'
import { suggestPunchingReinforcement } from '../engine/reinforcement-design'
import { Button } from './Button'
import { CalculationForm } from './CalculationForm'
import { ResultsPanel } from './ResultsPanel'
import { PunchingDiagram } from './PunchingDiagram'
import { OpeningsDiagram } from './OpeningsDiagram'
import { CalculationReport } from './CalculationReport'
import { formatDate } from './format'
import '../punching.css'

const freshInput = (): CalculationInput => ({
  ...DEFAULT_CALCULATION_INPUT,
  openings: [],
})

export default function PunchingWorkspace() {
  const [title, setTitle] = useState('Расчёт на продавливание')
  const [input, setInput] = useState<CalculationInput>(freshInput)
  const [notice, setNotice] = useState('')
  const result = useMemo(() => calculatePunching(input), [input])
  const suggestion = useMemo(() => suggestPunchingReinforcement(input), [input])
  const isInitial = title === 'Расчёт на продавливание' && JSON.stringify(input) === JSON.stringify(freshInput())

  const updateInput = (next: CalculationInput) => {
    setInput(next)
    setNotice('')
  }

  const handleNew = () => {
    if (!isInitial && !window.confirm('Сбросить исходные данные и начать новый расчёт?')) return
    setTitle('Расчёт на продавливание')
    setInput(freshInput())
    setNotice('')
  }

  const handlePrint = () => {
    const previousTitle = document.title
    document.title = `${title.trim() || 'Расчёт'} — продавливание`
    window.print()
    document.title = previousTitle
  }

  return (
    <div className="punching-workspace workspace">
      <nav className="workspace-nav no-print" aria-label="Навигация по модулю">
        <Link to="/" className="back-link">
          <ArrowLeft size={17} aria-hidden="true" />
          Все модули
        </Link>
        <span>ПР–001</span>
      </nav>

      <div className="no-print mb-6 flex flex-col gap-5 border-b border-border pb-6 pt-8 xl:flex-row xl:items-end xl:justify-between">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-3">
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-primary">СП 63.13330.2018</p>
            <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">п. 8.1.46–8.1.52 · приложения А4, А5</span>
          </div>
          <label htmlFor="punching-title" className="sr-only">Название расчёта</label>
          <input
            id="punching-title"
            value={title}
            maxLength={120}
            onChange={(event) => setTitle(event.target.value)}
            className="mt-2 min-h-12 w-full max-w-3xl border-0 border-b border-transparent bg-transparent px-0 text-2xl font-semibold tracking-tight outline-none transition-colors hover:border-border focus:border-primary focus:ring-0 sm:text-3xl"
            placeholder="Название расчёта"
          />
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            {input.columnShape === 'pylonEnd' ? 'Торец пилона · П-образный контур' : 'Внутренняя колонна · замкнутый контур'} · сосредоточенные сила и моменты · отверстия и поперечная арматура
          </p>
          {notice ? <p className="mt-3 text-sm text-[var(--success)]" role="status">{notice}</p> : null}
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          <Button type="button" variant="outline" onClick={handleNew} className="min-h-11 rounded-none px-4">
            <FilePlus2 className="mr-2 h-4 w-4" aria-hidden="true" /> Новый
          </Button>
          <Button type="button" variant="outline" onClick={handlePrint} className="min-h-11 rounded-none px-4">
            <Printer className="mr-2 h-4 w-4" aria-hidden="true" /> Печать / PDF
          </Button>
        </div>
      </div>

      <div className="grid min-w-0 grid-cols-1 gap-6 lg:grid-cols-[300px_minmax(0,1fr)] xl:grid-cols-[320px_minmax(0,1fr)_340px] 2xl:grid-cols-[340px_minmax(0,1fr)_360px]">
        <div className="no-print order-1 min-w-0">
          <CalculationForm input={input} result={result} onChange={updateInput} />
        </div>

        <div className="order-3 min-w-0 space-y-6 lg:order-2" id="calculation-print-area">
          <header className="print-report-header mb-8 hidden border-b-2 border-foreground pb-5">
            <p className="font-mono text-xs uppercase tracking-[0.14em]">Расчётная записка · СП 63.13330.2018</p>
            <h1 className="mt-2 text-2xl font-semibold">{title.trim() || 'Расчёт на продавливание'}</h1>
            <p className="mt-2 text-sm">Пункты 8.1.46–8.1.52 · сформировано {formatDate(new Date())}</p>
          </header>
          <section className="border border-border bg-card p-5 sm:p-6">
            <PunchingDiagram input={input} result={result} suggestion={suggestion} />
          </section>
          {input.openings.length > 0 ? (
            <section className="opening-diagram-section border border-border bg-card p-5 sm:p-6">
              <OpeningsDiagram input={input} result={result} />
            </section>
          ) : null}
          <section className="border border-border bg-card p-5 sm:p-6">
            <CalculationReport input={input} result={result} suggestion={suggestion} />
          </section>
        </div>

        <ResultsPanel
          input={input}
          result={result}
          suggestion={suggestion}
          onApplySuggestion={(recommended) => {
            setInput(recommended)
            setNotice('Поперечная арматура применена, расчёт обновлён.')
          }}
        />
      </div>
    </div>
  )
}
