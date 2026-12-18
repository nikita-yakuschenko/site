'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { copy, nbspText } from '../lib/copy'
import { MODULAR_QUIZ, MODULAR_QUIZ_COPY } from '../lib/modular-quiz'
import { noAutofillFieldProps, noAutofillFormProps } from '../lib/no-autofill'
import {
  isValidName,
  isValidRuMobile,
  phoneE164,
  sanitizeName,
} from '../lib/phone'
import { readRegionCode } from '../lib/regions'
import { SITE } from '../lib/site'
import { FloatingField } from './floating-field'
import { FormSuccessAnimation } from './form-success-animation'
import { LeadSubmitFeedback } from './lead-submit-feedback'
import { PhoneInput } from './phone-input'
import { submitLead, type LeadAttempt } from './submit-site-lead'
import { useLeadCaptcha } from './use-lead-captcha'
import './modular-quiz.css'

type Answers = Record<string, string>
type FieldErrors = { name?: boolean; phone?: boolean; consent?: boolean }
type Phase = 'idle' | 'sending' | 'success' | 'done'
type Direction = 'forward' | 'back'

/** Клавиши, которые двигают фокус в радиогруппе, не выбирая ответ. */
const NAV_KEYS = /^(Arrow(Up|Down|Left|Right)|Home|End)$/

/** Вопрос в виде, пригодном для рендера: подпись варианта уже строкой. */
type QuizQuestion = {
  id: string
  title: string
  message: string
  options: string[]
}

type QuizData = {
  title: string
  body: string
  manager: { name: string; role: string; photo: string }
  contacts: { title: string; message: string }
  questions: QuizQuestion[]
  submitLabel: string
}

function readText(value: unknown): string {
  return typeof value === 'string' ? value.trim() : ''
}

/** Вариант приходит строкой или объектом `{ label, weight }` из CMS. */
function readOption(option: unknown): string {
  if (typeof option === 'string') return option.trim()
  if (option && typeof option === 'object') {
    return readText((option as Record<string, unknown>).label)
  }
  return ''
}

/**
 * Проверяет данные блока и переводит их в модель рендера.
 *
 * Невалидный или пустой квиз — `null`: блок не рисует пустую рамку и не
 * падает на обращении к отсутствующим вопросам. Вступление, менеджер и
 * контакты при отсутствии берутся из принятого квиза — без них блок из CMS
 * не должен пропадать целиком.
 */
function readQuiz(value: unknown): QuizData | null {
  if (!value || typeof value !== 'object') return null
  const source = value as Record<string, unknown>
  const intro = (source.intro && typeof source.intro === 'object' ? source.intro : {}) as Record<string, unknown>
  const manager = (source.manager && typeof source.manager === 'object' ? source.manager : {}) as Record<string, unknown>
  const contacts = (source.contacts && typeof source.contacts === 'object' ? source.contacts : {}) as Record<string, unknown>
  const rawQuestions = source.questions
  if (!Array.isArray(rawQuestions) || rawQuestions.length === 0) return null

  const questions = rawQuestions.map((raw, index) => {
    const item = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>
    const options = Array.isArray(item.options) ? item.options.map(readOption).filter(Boolean) : []
    return {
      id: readText(item.id) || `q${index + 1}`,
      title: readText(item.title),
      message: readText(item.message),
      options,
    }
  })
  if (questions.some((item) => !item.title || item.options.length === 0)) return null

  return {
    title: readText(intro.title) || MODULAR_QUIZ.intro.title,
    body: readText(intro.body) || MODULAR_QUIZ.intro.body,
    manager: {
      name: readText(manager.name) || MODULAR_QUIZ.manager.name,
      role: readText(manager.role) || MODULAR_QUIZ.manager.role,
      photo: readText(manager.photo) || MODULAR_QUIZ.manager.photo,
    },
    contacts: {
      title: readText(contacts.title) || MODULAR_QUIZ.contacts.title,
      message: readText(contacts.message) || MODULAR_QUIZ.contacts.message,
    },
    questions,
    submitLabel: readText(source.submitLabel) || MODULAR_QUIZ.submitLabel,
  }
}

/** Ответы одной строкой в сообщение заявки: менеджер видит их до звонка. */
function answersMessage(data: QuizData, answers: Answers): string {
  return data.questions
    .map((item) => `${item.title}: ${answers[item.id] || '—'}`)
    .join('\n')
}

export type QuizBlockProps = {
  /** Данные квиза: вопросы, варианты, менеджер, контакты. */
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
  const data = readQuiz(quiz)
  if (!data) return null
  return <QuizView data={data} heading={heading} submitLabel={submitLabel} />
}

function QuizView({
  data,
  heading,
  submitLabel,
}: {
  data: QuizData
  heading?: string | null
  submitLabel?: string | null
}) {
  // Тексты подтверждения и сноски живут в конфиге: режим переключается
  // флагом, компонент не знает конкретных формулировок.
  const quizCopy = MODULAR_QUIZ_COPY.testMode ? MODULAR_QUIZ_COPY.test : MODULAR_QUIZ_COPY.live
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

  // Заявка уходит тем же путём, что и остальные формы сайта: невидимая
  // капча выдаёт одноразовый токен, попытка хранит requestId для повтора.
  const captcha = useLeadCaptcha(phase !== 'done' && step === data.questions.length)
  const attempt = useRef<LeadAttempt['current']>(null)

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
  const lastScreen = useRef('0:false')

  const totalSteps = data.questions.length + 1
  const contactsStep = data.questions.length
  const question = data.questions[step]
  const contacts = step === contactsStep
  const finished = phase === 'done'
  const message = contacts ? data.contacts.message : question?.message ?? ''
  const title = heading?.trim() || data.title
  const buttonLabel = submitLabel?.trim() || data.submitLabel

  // Новый экран получает фокус на заголовке: с клавиатуры и в скринридере
  // сразу слышно, какой шаг открылся. При возврате фокус остаётся на выборе,
  // который человек уже сделал, — так его не приходится искать заново.
  useEffect(() => {
    const screen = `${step}:${finished}`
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
  }, [step, finished])

  function goBack() {
    if (step === 0) return
    chosenStep.current = -1
    setErrors({})
    setDirection('back')
    focusSelected.current = true
    setStep(step - 1)
  }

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

  function choose(id: string, option: string) {
    if (chosenStep.current === step) return
    chosenStep.current = step
    setAnswers((prev) => ({ ...prev, [id]: option }))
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
    if (invalid.name) return nameField.current?.focus()
    if (invalid.phone) return phoneField.current?.focus()
    if (invalid.consent) return

    setPhase('sending')
    setDirection('forward')
    setSubmitError(false)
    try {
      const captchaToken = await captcha.verify()
      // Форма могла закрыться, пока шла проверка безопасности.
      if (!captcha.isActive()) return
      await submitLead(
        {
          name: trimmed,
          phone: phoneE164(phone),
          message: answersMessage(data, answers),
          consent,
          siteId: SITE.id,
          pageId: 'quiz-modular',
          formId: 'quiz-modular',
          captchaToken,
          sourceUrl: window.location.href,
          sourcePath: window.location.pathname,
          meta: {
            quiz: 'modular',
            answers,
            region: readRegionCode(),
            pageTitle: document.title,
          },
        },
        attempt,
        fetch,
        captcha.submissionSignal(),
      )
      if (!captcha.isActive()) return
      setPhase('success')
    } catch (error) {
      if (!captcha.isActive()) return
      // Без настроенного приёмника или капчи заявка не уходит: говорим об
      // этом прямо, а не показываем ложное подтверждение.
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
      const active = !contacts && !finished && index === step
      return {
        key: item.id,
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
                <label className="mquiz__option" key={option}>
                  <input
                    type="radio"
                    name={item.id}
                    value={option}
                    checked={answers[item.id] === option}
                    onChange={() => choose(item.id, option)}
                    onClick={(event) => {
                      if (event.detail > 1) return
                      choose(item.id, option)
                    }}
                    onKeyDown={(event) => {
                      if (NAV_KEYS.test(event.key)) {
                        moveFocus(event)
                        return
                      }
                      if (event.key !== 'Enter' && event.key !== ' ') return
                      event.preventDefault()
                      choose(item.id, option)
                    }}
                  />
                  <span>{nbspText(option)}</span>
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
    active: contacts && !finished,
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
            {nbspText(data.contacts.title)}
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

          {captcha.widget}

          <div className="mquiz__actions">
            <button className="btn btn-yellow lead-card__submit" type="submit" disabled={phase === 'sending'}>
              {phase === 'sending' ? 'Проверяем' : buttonLabel}
            </button>
          </div>
          {submitError ? (
            <p className="mquiz__error" role="alert">{nbspText(copy.leadError)}</p>
          ) : null}
          {quizCopy.notice ? (
            <p className="mquiz__note">{nbspText(quizCopy.notice)}</p>
          ) : null}
        </form>

        {/* Отправка и успех живут поверх формы контактов в той же ячейке
            сетки: подложка absolute, поэтому высота панели не меняется. */}
        {phase === 'sending' ? <LeadSubmitFeedback status="sending" /> : null}
        {phase === 'success' ? (
          <FormSuccessAnimation
            active
            className="lead-submit-feedback mquiz__feedback"
            title={nbspText(quizCopy.successTitle)}
            description={nbspText(quizCopy.successBody)}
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

  screens.push({
    key: 'done',
    active: finished,
    node: (
      <div className="mquiz__done">
        <h2 className="mquiz__title" ref={finished ? headingRef : null} tabIndex={-1}>
          {nbspText(quizCopy.doneTitle)}
        </h2>
        <p className="mquiz__done-text">{nbspText(quizCopy.successBody)}</p>
        <Link className="btn btn-yellow" href="/catalog">
          {nbspText('Перейти к проектам')}
        </Link>
      </div>
    ),
  })

  return (
    <section className="section section--muted mquiz">
      <div className="section__inner">
        <div className="mquiz__head">
          <h1>{nbspText(title)}</h1>
          {data.body ? <p className="mquiz__lead">{nbspText(data.body)}</p> : null}
        </div>

        <div className="mquiz__layout">
          <aside className="mquiz__manager">
            <Image
              className="mquiz__photo"
              src={data.manager.photo}
              alt={`${data.manager.name}, ${data.manager.role.toLowerCase()}`}
              width={512}
              height={512}
              sizes="(min-width: 1024px) 280px, 64px"
            />
            <div>
              <p className="mquiz__manager-name">{nbspText(data.manager.name)}</p>
              <p className="mquiz__manager-role">{nbspText(data.manager.role)}</p>
            </div>
            <p className="mquiz__message">{nbspText(message)}</p>
          </aside>

          <div className="mquiz__card">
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
                  <span key={index} className={finished || index <= step ? 'is-on' : undefined} />
                ))}
              </div>
            </div>

            {phase === 'idle' ? (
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
