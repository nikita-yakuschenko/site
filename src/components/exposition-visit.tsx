'use client'
import { CMSContentBlock } from './cms-content'
import Image from 'next/image'
import { LeadDialogButton } from './lead-dialog'

const benefits = [
  ['Пройдитесь по дому', 'Почувствуйте пространство и реальные размеры комнат.'],
  ['Сравните решения', 'Оцените планировки и выберите то, что подходит вашей семье.'],
  ['Посмотрите материалы', 'Рассмотрите фасады, окна, отделку и детали сборки вблизи.'],
  ['Обсудите свой проект', 'Задайте вопросы о доме, комплектации и строительстве.'],
]

/* Лид и запись на просмотр включаются только там, где блок стоит отдельной
   посадочной секцией, как в прототипе. Страницы /exposition их не получают. */
export function ExpositionVisit({ showLead = false, withCta = false }: { showLead?: boolean; withCta?: boolean }) {
  return (<CMSContentBlock cmsBlockKey="ExpositionVisit">{( 
    <section className="section exposition-visit" aria-labelledby="visit-title">
      <div className="section__inner">
        <div className="exposition-visit__top">
          <div className="exposition-visit__heading">
            <h2 id="visit-title">Не выбирайте дом<br />по картинке</h2>
            {showLead ? <p className="exposition-visit__lead">Посмотрите наши дома вживую. Пройдитесь по комнатам, оцените материалы, планировки и качество исполнения.</p> : null}
            {withCta ? <LeadDialogButton label="Записаться на просмотр" heading="Записаться на просмотр"
              body="Оставьте контакты, мы запишем на просмотр выставочного дома." submitLabel="Оставить заявку"
              pageId="quiz-modular" formId="exposition-view" meta={{ requestType: 'exposition-view' }} /> : null}
          </div>
          <div className="exposition-visit__photo">
            <Image src="/img/pages/exposition-interior.jpg" alt="Гостиная и обеденная зона дома на площадке Высокий Квартал"
              fill sizes="(max-width: 767px) 100vw, 55vw" />
          </div>
        </div>
        <ul className="exposition-benefits">{benefits.map(([title, body]) => (
          <li key={title}><h3>{title}</h3><p>{body}</p></li>
        ))}</ul>
      </div>
    </section>
  )}</CMSContentBlock>)
}
