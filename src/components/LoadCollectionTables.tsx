import './LoadCollectionTables.css'
import { formatGamma, formatLoad } from '../modules/load-collection'
import type { LoadCollectionReport } from '../modules/types'

export function LoadCollectionTables({ report }: { report: LoadCollectionReport }) {
  return (
    <section className="load-report" aria-labelledby="load-report-title">
      <div className="load-report__heading">
        <p className="technical-label">СП 20.13330.2016 · на 1 м²</p>
        <h4 id="load-report-title">Таблицы нагрузок</h4>
        <p>{report.activeFloorName}</p>
      </div>

      <p className="load-report__scroll-hint">Таблицы прокручиваются по горизонтали →</p>

      <dl className="load-report__live">
        <div><dt>Полная полезная</dt><dd>{formatLoad(report.fullLiveLoad)} кгс/м²</dd></div>
        <div><dt>Длительная часть</dt><dd>{formatLoad(report.longLiveLoad)} кгс/м²</dd></div>
        <div><dt>Кратковременная часть</dt><dd>{formatLoad(report.shortLiveLoad)} кгс/м²</dd></div>
        <div><dt>Коэффициент γf</dt><dd>{formatGamma(report.liveGamma)}</dd></div>
      </dl>

      {report.tables.map((table, tableIndex) => (
        <article className={`load-table load-table--${table.id}`} key={table.id} data-load-group={table.id}>
          <div className="load-table__scroll" role="group" aria-label={`${table.title}; доступна горизонтальная прокрутка`} tabIndex={0}>
            <table>
              <caption><span>0{tableIndex + 1}</span>{table.title}</caption>
              <thead>
                <tr>
                  <th scope="col">Наименование нагрузки</th>
                  <th scope="col">Нормативная qн<br /><span>кгс/м²</span></th>
                  <th scope="col">γf</th>
                  <th scope="col">Расчётная qр<br /><span>кгс/м²</span></th>
                </tr>
              </thead>
              <tbody>
                {table.rows.length === 0 ? (
                  <tr><td colSpan={4} className="load-table__empty">Нагрузки этой группы отсутствуют.</td></tr>
                ) : table.rows.map((row) => (
                  <tr key={row.id}>
                    <th scope="row">{row.name}</th>
                    <td>{formatLoad(row.normative)}</td>
                    <td>{formatGamma(row.gamma)}</td>
                    <td>{formatLoad(row.design)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row">Сумма по группе</th>
                  <td>{formatLoad(table.totalNormative)}</td>
                  <td>—</td>
                  <td>{formatLoad(table.totalDesign)}</td>
                </tr>
                <tr>
                  <th scope="row" colSpan={3}>Средний коэффициент надёжности γf,ср = Σqр / Σqн</th>
                  <td>{table.averageGamma === null ? '—' : formatGamma(table.averageGamma)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </article>
      ))}

      <table className="load-report__grand-total">
        <caption>Итого по всем группам</caption>
        <tbody>
          <tr><th scope="row">Σqн, кгс/м²</th><td>{formatLoad(report.totalNormative)}</td></tr>
          <tr><th scope="row">Σqр, кгс/м²</th><td>{formatLoad(report.totalDesign)}</td></tr>
          <tr><th scope="row">Средний γf,ср</th><td>{report.averageGamma === null ? '—' : formatGamma(report.averageGamma)}</td></tr>
        </tbody>
      </table>
    </section>
  )
}
