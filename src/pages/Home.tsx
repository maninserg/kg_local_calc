import { ArrowUpRight } from 'lucide-react'
import { Link } from 'react-router'
import { AppMark } from '../components/AppMark'
import { calculationModules } from '../modules/registry'

export default function Home() {
  return (
    <>
      <section className="home-intro" aria-labelledby="home-title">
        <div className="home-intro__main">
          <p className="technical-label">
            <span aria-hidden="true">::</span> Локальная расчётная среда
          </p>
          <h1 id="home-title">
            Железобетон.
            <br />
            Модуль за модулем.
          </h1>
          <p className="home-intro__lead">
            Единое рабочее пространство для расчётов железобетонных элементов.
            Исходные данные, результаты и PDF‑отчёты остаются в вашем браузере.
          </p>
        </div>
        <div className="home-intro__aside">
          <AppMark className="home-intro__mark" />
          <dl className="environment-list">
            <div>
              <dt>Нормативная база</dt>
              <dd>СП 63.13330.2018</dd>
            </div>
            <div>
              <dt>Хранение данных</dt>
              <dd>Локально</dd>
            </div>
            <div>
              <dt>Доступ</dt>
              <dd>Без авторизации</dd>
            </div>
          </dl>
        </div>
      </section>

      <section className="modules-section" aria-labelledby="modules-title">
        <header className="section-heading">
          <div>
            <p className="technical-label">Рабочая область</p>
            <h2 id="modules-title">Расчётные модули</h2>
          </div>
          <p className="module-count" aria-label={`Доступно модулей: ${calculationModules.length}`}>
            {String(calculationModules.length).padStart(2, '0')}
          </p>
        </header>

        <div className="module-list">
          {calculationModules.map((module) => (
            <Link
              className="module-row"
              to={`/modules/${module.id}`}
              key={module.id}
            >
              <div className="module-row__code">{module.code}</div>
              <div className="module-row__content">
                <h3>{module.title}</h3>
                <p>{module.description}</p>
              </div>
              <div className="module-row__meta">
                <span>{module.category}</span>
                <small>{module.basis}</small>
              </div>
              <ArrowUpRight className="module-row__arrow" aria-hidden="true" />
            </Link>
          ))}
        </div>
      </section>
    </>
  )
}
