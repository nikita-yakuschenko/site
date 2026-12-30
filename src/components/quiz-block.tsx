'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { copy, nbspText } from '../lib/copy'
import { QUIZ_COPY, QUIZ_DELIVERY_COPY, type QuizDeliveryKey } from '../lib/quiz/copy'
import { quizModel, type QuizModel } from '../lib/quiz/model'
import { submitQuizResponse, type QuizAttempt, type QuizReceipt } from '../lib/quiz/submit'
import { noAutofillFieldProps, noAutofillFormProps } from '../lib/no-autofill'
import {
  isValidName,
  isValidRuMobile,
  phoneE164,
  sanitizeName,
} from '../lib/phone'
import { FloatingField } from './floating-field'
import { FormSuccessAnimation } from './form-success-animation'
import { LeadSubmitFeedback } from './lead-submit-feedback'
import { PhoneInput } from './phone-input'
import { trackMetricaAction } from '../lib/metrica-form-goals'
import './modular-quiz.css'

type Answers = Record<string, string>
type FieldErrors = { name?: boolean; phone?: boolean; consent?: boolean }
type Phase = 'idle' | 'sending' | 'success' | 'done'
type Direction = 'forward' | 'back'

/** Клавиши, которые двигают фокус в радиогруппе, не выбирая ответ. */
const NAV_KEYS = /^(Arrow(Up|Down|Left|Right)|Home|End)$/

/**
 * Проверяет данные блока и переводит их в модель рендера.
 *
 * Невалидный или пустой квиз — `null`: блок не рисует пустую рамку и не
 * падает на обращении к отсутствующим вопросам. Вступление, менеджер и
 * экран контактов берутся из конфига: в CMS их пока нет.
 */

export type QuizBlockProps = {
  /** Опубликованный квиз из CMS: вопросы, варианты и режим контактов. */
  quiz?: unknown
  /** Заголовок блока; без него берётся заголовок из данных. */
  heading?: string | null
  /** Подпись кнопки отправки; без неё берётся из данных. */
  submitLabel?: string | null
}

/**
 * Блок `quiz` для рендера из CMS.
 *
 * Разметка и поведение — принятый вид квиза «Модульные дома». Без данных
 * возвращает `null`, поэтому пустой или неопубликованный квиз не оставляет
 * на странице пустую карточку.
 */
export function QuizBlock({ quiz, heading, submitLabel }: QuizBlockProps) {
  const data = quizModel(quiz)
  if (!data) return null
  return <QuizView data={data} heading={heading} submitLabel={submitLabel} />
}

function QuizView({
  data,
  heading,
  submitLabel,
}: {
  data: QuizModel
  heading?: string | null
  submitLabel?: string | null
}) {
  const [step, setStep] = useState(0)
  const [answers, setAnswers] = useState<Answers>({})
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [consent, setConsent] = useState(true)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [phase, setPhase] = useState<Phase>('idle')
  // Направление перехода: новый экран входит справа при движении вперёд
  // и слева при возврате.
  const [direction, setDirection] = useState<Direction>('forward')
  // Ошибка отправки: показываем её на экране контактов и разрешаем повтор.
  const [submitError, setSubmitError] = useState(false)
  // Ответ приёмника: от него зависит текст финала.
  const [receipt, setReceipt] = useState<QuizReceipt | null>(null)
  // Стартовый экран: до «Начать» в карточке только заголовок, лид и кнопка.
  const [started, setStarted] = useState(false)

  // Перестроение «фото справа → слева» анимируем через FLIP: запоминаем
  // положение менеджера до смены раскладки и доезжаем transform'ом из него.
  const cardRef = useRef<HTMLDivElement>(null)
  const managerRef = useRef<HTMLElement>(null)
  const managerLeft = useRef<number | null>(null)

  // Попытка хранит requestId для повтора: тот же ключ, пока не поменялись
  // ответы, контакты или страница.
  const attempt = useRef<QuizAttempt['current']>(null)
  // Время на странице: читаем часы после монтирования, чтобы рендер оставался
  // чистым. До первой секунды значение не нужно — отправка идёт позже.
  const startedAt = useRef(0)
  useEffect(() => {
    startedAt.current = Date.now()
  }, [])

  const headingRef = useRef<HTMLHeadingElement>(null)
  const options = useRef<HTMLFieldSetElement>(null)
  const nameField = useRef<HTMLInputElement>(null)
  const phoneField = useRef<HTMLInputElement>(null)
  // Один переход за раз: change и click от одного жеста приходят на один и
  // тот же шаг, второй вызов видит, что с этого шага уже ушли. Сравнение по
  // номеру шага, а не по времени события: метка времени в части браузеров
  // приходит нулевой и заблокировала бы первый же выбор.
  const chosenStep = useRef(-1)
  // Возврат ставит фокус на выбранный вариант, остальные экраны — на заголовок.
  const focusSelected = useRef(false)
  // Последний показанный экран. Под StrictMode эффект запускается дважды,
  // поэтому фокус переносим только при реальной смене шага, а не на монтировании.
  const lastScreen = useRef('false:0:false')

  const totalSteps = data.questions.length + 1
  const contactsStep = data.questions.length
  const question = data.questions[step]
  const contacts = step === contactsStep
  const finished = phase === 'done'
  const deliveryKey: QuizDeliveryKey = receipt ? (receipt.stored ? receipt.delivery : 'noContact') : 'queued'
  const deliveryCopy = QUIZ_DELIVERY_COPY[deliveryKey]
  // Финальный экран из CMS заменяет только «Заявка принята»; тестовый режим и
  // ошибки передачи остаются с честным системным текстом.
  const useCmsFinal = deliveryKey === 'queued' || deliveryKey === 'sent'
  const finalCopy = useCmsFinal
    ? { title: data.final.title || deliveryCopy.title, body: data.final.text || deliveryCopy.body }
    : deliveryCopy
  const finalCta = data.final.cta || { label: 'Перейти к проектам', href: '/catalog' }
  const message = !started || contacts
    ? data.manager.text || QUIZ_COPY.contacts.message
    : question?.message ?? ''
  const title = heading?.trim() || data.intro.heading || QUIZ_COPY.title
  const lead = data.intro.text || QUIZ_COPY.lead
  const contactsHeading = data.contacts.heading || QUIZ_COPY.contacts.title
  const managerName = data.manager.name || QUIZ_COPY.manager.name
  const managerRole = data.manager.role || QUIZ_COPY.manager.role
  const buttonLabel = submitLabel?.trim() || QUIZ_COPY.submitLabel

  // Новый экран получает фокус на заголовке: с клавиатуры и в скринридере
  // сразу слышно, какой шаг открылся. При возврате фокус остаётся на выборе,
  // который человек уже сделал, — так его не приходится искать заново.
  useEffect(() => {
    const screen = `${started}:${step}:${finished}`
    if (lastScreen.current === screen) return
    lastScreen.current = screen
    if (focusSelected.current) {
      focusSelected.current = false
      const chosen = options.current?.querySelector<HTMLInputElement>('input:checked')
      if (chosen) {
        chosen.focus()
        return
      }
    }
    headingRef.current?.focus()
  }, [started, step, finished])

  function goBack() {
    if (step === 0) return
    chosenStep.current = -1
    setErrors({})
    setDirection('back')
    focusSelected.current = true
    setStep(step - 1)
  }

  // Старт запоминает, где стояла рамка менеджера. После перерисовки FLIP-эффект
  // доезжает из этой точки до нового места — справа налево.
  function start() {
    if (started) return
    managerLeft.current = managerRef.current?.getBoundingClientRect().left ?? null
    setStarted(true)
  }

  // Подъём блока из блюра и переезд менеджера. Меняются только transform,
  // opacity и filter; раскладка уже в конечном положении, поэтому высота
  // рамок не скачет. При reduce всё сразу стоит на месте без анимации.
  useLayoutEffect(() => {
    if (!started) return
    const card = cardRef.current
    const manager = managerRef.current
    if (!card || !manager) return
    const from = managerLeft.current
    managerLeft.current = null
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    // fill: 'both' держит невидимость карточки в паузе до подъёма. После
    // конца анимацию снимаем: финальные opacity/filter/transform не должны
    // оставаться на элементе и держать лишний контекст наложения.
    const settle = (animation: Animation) => {
      animation.finished.then(() => animation.cancel()).catch(() => {})
    }

    // На узких экранах рамка менеджера остаётся под квизом: горизонтального
    // переезда нет, только общий подъём карточки.
    if (from !== null && Math.abs(from - manager.getBoundingClientRect().left) > 1) {
      const shift = from - manager.getBoundingClientRect().left
      settle(manager.animate(
        [
          { transform: `translateX(${shift}px)` },
          { transform: 'translateX(0)' },
        ],
        { duration: 520, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'both' },
      ))
    }
    settle(card.animate(
      [
        { opacity: 0, filter: 'blur(10px)', transform: 'translateY(16px)' },
        { opacity: 1, filter: 'blur(0px)', transform: 'translateY(0)' },
      ],
      { duration: 440, delay: 100, easing: 'cubic-bezier(0.23, 1, 0.32, 1)', fill: 'both' },
    ))
  }, [started])

  // Стрелки только переносят фокус: ни один вариант не отмечается и не
  // выглядит выбранным до явного подтверждения Enter/Space или кликом.
  function moveFocus(event: React.KeyboardEvent<HTMLInputElement>) {
    const inputs = Array.from(options.current?.querySelectorAll('input') ?? [])
    const index = inputs.indexOf(event.currentTarget)
    if (index < 0) return
    const last = inputs.length - 1
    let next = index
    if (event.key === 'ArrowDown' || event.key === 'ArrowRight') next = index === last ? 0 : index + 1
    else if (event.key === 'ArrowUp' || event.key === 'ArrowLeft') next = index === 0 ? last : index - 1
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = last
    event.preventDefault()
    inputs[next]?.focus()
  }

  function choose(key: string, value: string) {
    if (chosenStep.current === step) return
    chosenStep.current = step
    setAnswers((prev) => ({ ...prev, [key]: value }))
    setErrors({})
    setDirection('forward')
    setStep(step + 1)
  }

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (phase === 'sending') return
    const trimmed = name.trim()
    const invalid = {
      name: !isValidName(trimmed),
      phone: !isValidRuMobile(phone),
      consent: !consent,
    }
    setErrors(invalid)
    if (invalid.name || invalid.phone || invalid.consent) trackMetricaAction('form_error')
    if (invalid.name) return nameField.current?.focus()
    if (invalid.phone) return phoneField.current?.focus()
    if (invalid.consent) return

    setPhase('sending')
    setDirection('forward')
    setSubmitError(false)
    try {
      const result = await submitQuizResponse({
        quiz: data.slug,
        answers: data.questions.flatMap((item) => {
          const value = answers[item.key]
          return value ? [{ key: item.key, value }] : []
        }),
        contact: { name: trimmed, phone: phoneE164(phone) },
        page: window.location.pathname,
        durationMs: startedAt.current ? Date.now() - startedAt.current : undefined,
      }, attempt, fetch)
      setReceipt(result)
      setPhase('success')
    } catch (error) {
      // Повтор после 502/503 или обрыва уйдёт с тем же requestId.
      console.error(error)
      setSubmitError(true)
      setPhase('idle')
    }
  }

  // Все экраны остаются в раскладке одной ячейкой сетки: высоту панели задаёт
  // самый высокий из них, поэтому карточка не меняет размер ни при переходе,
  // ни при показе ошибок. Неактивные экраны скрыты и не берут фокус.
  const screens: { key: string; active: boolean; node: ReactNode }[] = data.questions.map(
    (item, index) => {
      const active = started && !contacts && !finished && index === step
      return {
        key: item.key,
        active,
        node: (
          <form className="mquiz__form" onSubmit={(event) => event.preventDefault()} noValidate>
            <h2
              className="mquiz__title"
              id={`mquiz-question-${index}`}
              ref={active ? headingRef : null}
              tabIndex={-1}
            >
              {index + 1}. {nbspText(item.title)}
            </h2>
            <fieldset
              className="mquiz__options"
              ref={active ? options : null}
              role="radiogroup"
              aria-labelledby={`mquiz-question-${index}`}
              onClickCapture={(event) => {
                // Второй клик двойного щелчка попадает уже в вариант
                // следующего шага: не даём ему отметить ответ.
                if (event.detail > 1) event.preventDefault()
              }}
            >
              <legend className="visually-hidden">{nbspText(item.title)}</legend>
              {item.options.map((option) => (
                <label className="mquiz__option" key={option.value}>
                  <input
                    type="radio"
                    name={item.key}
                    value={option.value}
                    checked={answers[item.key] === option.value}
                    onChange={() => choose(item.key, option.value)}
                    onClick={(event) => {
                      if (event.detail > 1) return
                      choose(item.key, option.value)
                    }}
                    onKeyDown={(event) => {
                      if (NAV_KEYS.test(event.key)) {
                        moveFocus(event)
                        return
                      }
                      if (event.key !== 'Enter' && event.key !== ' ') return
                      event.preventDefault()
                      choose(item.key, option.value)
                    }}
                  />
                  <span>{nbspText(option.label)}</span>
                </label>
              ))}
            </fieldset>
          </form>
        ),
      }
    },
  )

  screens.push({
    key: 'contacts',
    active: started && contacts && !finished,
    node: (
      <>
        <form
          className="mquiz__form mquiz__form--contacts lead-form"
          onSubmit={submit}
          noValidate
          inert={phase !== 'idle' ? true : undefined}
          {...noAutofillFormProps}
        >
          <h2 className="mquiz__title" ref={contacts && !finished ? headingRef : null} tabIndex={-1}>
            {nbspText(contactsHeading)}
          </h2>

          <FloatingField label="Имя" labelId="mquiz-name-label">
            <input
              ref={nameField}
              id="mquiz-name"
              name="name"
              type="text"
              placeholder=" "
              {...noAutofillFieldProps}
              value={name}
              aria-labelledby="mquiz-name-label"
              aria-invalid={errors.name || undefined}
              aria-describedby={errors.name ? 'mquiz-name-error' : undefined}
              className={errors.name ? 'is-invalid' : undefined}
              onInput={(event) => {
                const field = event.currentTarget
                const caret = field.selectionStart ?? 0
                const before = field.value.slice(0, caret)
                const dropped = before.length - sanitizeName(before).length
                field.value = sanitizeName(field.value)
                const position = Math.max(0, caret - dropped)
                field.setSelectionRange(position, position)
                setName(field.value)
                setErrors((prev) => ({ ...prev, name: false }))
              }}
            />
            {errors.name ? (
              <span className="lead-field__error is-quiet" id="mquiz-name-error" role="alert">
                {nbspText('Укажите имя буквами')}
              </span>
            ) : null}
          </FloatingField>

          <FloatingField label="Телефон" labelId="mquiz-phone-label">
            <PhoneInput
              ref={phoneField}
              id="mquiz-phone"
              name="phone"
              placeholder={copy.phonePlaceholder}
              {...noAutofillFieldProps}
              value={phone}
              aria-labelledby="mquiz-phone-label"
              aria-invalid={errors.phone || undefined}
              aria-describedby={errors.phone ? 'mquiz-phone-error' : undefined}
              className={errors.phone ? 'is-invalid' : undefined}
              onValueChange={setPhone}
              onEdited={() => setErrors((prev) => ({ ...prev, phone: false }))}
            />
            {errors.phone ? (
              <span className="lead-field__error is-quiet" id="mquiz-phone-error" role="alert">
                {nbspText('Введите номер полностью, с +7')}
              </span>
            ) : null}
          </FloatingField>

          <label className={errors.consent ? 'lead-form__consent is-invalid' : 'lead-form__consent'}>
            <input
              name="consent"
              type="checkbox"
              checked={consent}
              onChange={(event) => {
                setConsent(event.target.checked)
                setErrors((prev) => ({ ...prev, consent: false }))
              }}
            />
            <span>
              {nbspText(copy.consentPrefix)}
              <Link
                className="lead-form__consent-link"
                href={copy.personalDataHref}
                onClick={(event) => event.stopPropagation()}
              >
                {nbspText(copy.consentLinkLabel)}
              </Link>
            </span>
          </label>

          <div className="mquiz__actions">
            <button className="btn btn-yellow lead-card__submit" type="submit" disabled={phase === 'sending'}>
              {phase === 'sending' ? 'Проверяем' : buttonLabel}
            </button>
          </div>
          {submitError ? (
            <p className="mquiz__error" role="alert">{nbspText(copy.leadError)}</p>
          ) : null}
        </form>

        {/* Отправка и успех живут поверх формы контактов в той же ячейке
            сетки: подложка absolute, поэтому высота панели не меняется. */}
        {phase === 'sending' ? <LeadSubmitFeedback status="sending" /> : null}
        {phase === 'success' ? (
          <FormSuccessAnimation
            active
            className="lead-submit-feedback mquiz__feedback"
            title={nbspText(finalCopy.title)}
            description={nbspText(finalCopy.body)}
            onComplete={() => {
              // При reduce анимация заканчивается мгновенно: держим текстовое
              // подтверждение читаемым, иначе пользователь сразу увидит сводку.
              if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
                setPhase('done')
                return
              }
              window.setTimeout(() => {
                setPhase((current) => (current === 'success' ? 'done' : current))
              }, 2200)
            }}
          />
        ) : null}
      </>
    ),
  })

  screens.unshift({
    key: 'start',
    active: !started,
    node: (
      <div className="mquiz__start">
        <h1 className="mquiz__start-title" ref={!started ? headingRef : null} tabIndex={-1}>
          {nbspText(title)}
        </h1>
        <p className="mquiz__start-lead">{nbspText(lead)}</p>
        <button className="btn btn-yellow mquiz__start-btn" type="button" onClick={start}>
          {nbspText(QUIZ_COPY.startLabel)}
        </button>
      </div>
    ),
  })

  screens.push({
    key: 'done',
    active: finished,
    node: (
      <div className="mquiz__done">
        <h2 className="mquiz__title" ref={finished ? headingRef : null} tabIndex={-1}>
          {nbspText(finalCopy.title)}
        </h2>
        <p className="mquiz__done-text">{nbspText(finalCopy.body)}</p>
        <Link className="btn btn-yellow" href={finalCta.href}>
          {nbspText(finalCta.label)}
        </Link>
      </div>
    ),
  })

  return (
    <section className="section section--muted mquiz">
      <div className="section__inner">
        <div className="mquiz__layout" data-started={started ? 'true' : 'false'}>
          <aside className="mquiz__manager" ref={managerRef}>
            <Image
              className="mquiz__photo"
              src={QUIZ_COPY.manager.photo}
              alt={`${managerName}, ${managerRole.toLowerCase()}`}
              width={512}
              height={512}
              sizes="(min-width: 1024px) 226px, (min-width: 640px) 213px, 128px"
            />
            <div className="mquiz__manager-text">
              <div>
                <p className="mquiz__manager-name">{nbspText(managerName)}</p>
                <p className="mquiz__manager-role">{nbspText(managerRole)}</p>
              </div>
              <p className="mquiz__message">{nbspText(message)}</p>
            </div>
          </aside>

          <div className="mquiz__card" ref={cardRef}>
            {/* На старте прогресса нет: полоски шагов и счётчик появляются
                только с первого вопроса, поэтому стартовая карточка короче. */}
            {started ? (
              <div className="mquiz__progress">
                {/* Сверху — одна строка: слева «Назад», справа «Шаг M из N».
                    Кнопка появляется со второго шага, место под неё сохранено,
                    поэтому высота строки не меняется. */}
                <div className="mquiz__progress-row">
                  <div className="mquiz__back-slot">
                    {step > 0 && phase === 'idle' ? (
                      <button type="button" className="btn btn-outline-dark mquiz__back" onClick={goBack}>
                        Назад
                      </button>
                    ) : null}
                  </div>
                  <p className="mquiz__step">
                    {phase === 'sending'
                      ? 'Отправляем'
                      : phase === 'success' || finished
                        ? 'Готово'
                        : nbspText(`Шаг ${step + 1} из ${totalSteps}`)}
                  </p>
                </div>
                <div
                  className="mquiz__bar"
                  role="progressbar"
                  aria-label="Прогресс квиза"
                  aria-valuemin={1}
                  aria-valuemax={totalSteps}
                  aria-valuenow={finished ? totalSteps : step + 1}
                >
                  {Array.from({ length: totalSteps }, (_, index) => (
                    <span
                      key={index}
                      className={finished || index <= step ? 'is-on' : undefined}
                    />
                  ))}
                </div>
              </div>
            ) : null}

            {started && phase === 'idle' ? (
              <p className="visually-hidden" aria-live="polite">
                {nbspText(`Шаг ${step + 1} из ${totalSteps}.`)}
              </p>
            ) : null}

            <div className="mquiz__screens" data-dir={direction}>
              {screens.map(({ key, active, node }) => (
                <div
                  key={key}
                  className={active ? 'mquiz__screen is-active' : 'mquiz__screen'}
                  inert={active ? undefined : true}
                  aria-hidden={active ? undefined : true}
                >
                  {node}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
