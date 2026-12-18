'use client'

import Image from 'next/image'
import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { copy } from '../lib/copy'
import { noAutofillFieldProps, noAutofillFormProps } from '../lib/no-autofill'
import {
  MODULAR_QUIZ_CONTACTS,
  MODULAR_QUIZ_INTRO,
  MODULAR_QUIZ_MANAGER,
  MODULAR_QUIZ_QUESTIONS,
  MODULAR_QUIZ_TOTAL_STEPS,
  type ModularQuizQuestionId,
} from '../lib/modular-quiz'
import { submitMockQuizLead } from '../lib/modular-quiz-mock'
import { isValidName, isValidRuMobile, phoneE164, sanitizeName } from '../lib/phone'
import { PhoneInput } from './phone-input'
import './modular-quiz.css'

type Answers = Partial<Record<ModularQuizQuestionId, string>>
type FieldErrors = { question?: boolean; name?: boolean; phone?: boolean; consent?: boolean }
type Phase = 'idle' | 'sending' | 'done'

const CONTACTS_STEP = MODULAR_QUIZ_QUESTIONS.length

export function ModularQuiz() {
  const [step, setStep] = useState(0)
  const [answers, setAnswers] = useState<Answers>({})
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [consent, setConsent] = useState(false)
  const [errors, setErrors] = useState<FieldErrors>({})
  const [phase, setPhase] = useState<Phase>('idle')

  const heading = useRef<HTMLHeadingElement>(null)
  const options = useRef<HTMLFieldSetElement>(null)
  const nameField = useRef<HTMLInputElement>(null)
  const phoneField = useRef<HTMLInputElement>(null)
  const consentField = useRef<HTMLInputElement>(null)
  // Последний показанный экран. Под StrictMode эффект запускается дважды,
  // поэтому фокус переносим только при реальной смене шага, а не на монтировании.
  const lastScreen = useRef('0:false')

  const question = MODULAR_QUIZ_QUESTIONS[step]
  const contacts = step === CONTACTS_STEP
  const finished = phase === 'done'
  const message = contacts ? MODULAR_QUIZ_CONTACTS.message : question?.message ?? ''

  // Новый экран получает фокус на заголовке: с клавиатуры и в скринридере
  // сразу слышно, какой шаг открылся.
  useEffect(() => {
    const screen = `${step}:${finished}`
    if (lastScreen.current === screen) return
    lastScreen.current = screen
    heading.current?.focus()
  }, [step, finished])

  function goBack() {
    if (step === 0) return
    setErrors({})
    setStep(step - 1)
  }

  function next(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!question) return
    if (!answers[question.id]) {
      setErrors({ question: true })
      options.current?.querySelector<HTMLInputElement>('input')?.focus()
      return
    }
    setErrors({})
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
    if (invalid.consent) return consentField.current?.focus()

    setPhase('sending')
    await submitMockQuizLead({
      answers,
      name: trimmed,
      phone: phoneE164(phone),
      consent: true,
      sourcePath: window.location.pathname,
    })
    setPhase('done')
  }

  return (
    <section className="section section--muted mquiz">
      <div className="section__inner">
        <div className="mquiz__head">
          <h1>{MODULAR_QUIZ_INTRO.title}</h1>
          <p className="mquiz__lead">{MODULAR_QUIZ_INTRO.body}</p>
        </div>

        <div className="mquiz__layout">
          <aside className="mquiz__manager">
            <Image
              className="mquiz__photo"
              src={MODULAR_QUIZ_MANAGER.photo}
              alt={`${MODULAR_QUIZ_MANAGER.name}, ${MODULAR_QUIZ_MANAGER.role.toLowerCase()}`}
              width={512}
              height={512}
              sizes="(min-width: 1024px) 280px, 64px"
            />
            <div>
              <p className="mquiz__manager-name">{MODULAR_QUIZ_MANAGER.name}</p>
              <p className="mquiz__manager-role">{MODULAR_QUIZ_MANAGER.role}</p>
            </div>
            <p className="mquiz__message">{message}</p>
          </aside>

          <div className="mquiz__card">
            <div className="mquiz__progress">
              <p className="mquiz__step">
                {finished ? 'Готово' : `Шаг ${step + 1} из ${MODULAR_QUIZ_TOTAL_STEPS}`}
              </p>
              <div
                className="mquiz__bar"
                role="progressbar"
                aria-label="Прогресс квиза"
                aria-valuemin={1}
                aria-valuemax={MODULAR_QUIZ_TOTAL_STEPS}
                aria-valuenow={finished ? MODULAR_QUIZ_TOTAL_STEPS : step + 1}
              >
                {Array.from({ length: MODULAR_QUIZ_TOTAL_STEPS }, (_, index) => (
                  <span key={index} className={finished || index <= step ? 'is-on' : undefined} />
                ))}
              </div>
            </div>

            <p className="visually-hidden" aria-live="polite">
              {finished
                ? 'Квиз завершён. Заявка тестовая и никуда не отправлена.'
                : `Шаг ${step + 1} из ${MODULAR_QUIZ_TOTAL_STEPS}.`}
            </p>

            {finished ? (
              <div className="mquiz__done">
                <h2 className="mquiz__title" ref={heading} tabIndex={-1}>
                  Тестовая заявка: данные никуда не отправлены
                </h2>
                <p className="mquiz__done-text">
                  Квиз пройден до конца, но приёмник заявок — заглушка. Данные остались в этом
                  браузере и записаны только в консоль: ни в CRM, ни менеджеру, ни в почту они не
                  ушли. В рабочей версии здесь было бы подтверждение — Дмитрий связался бы с вами
                  и прислал расчёт.
                </p>
                <dl className="mquiz__summary">
                  {MODULAR_QUIZ_QUESTIONS.map((item) => (
                    <div className="mquiz__summary-row" key={item.id}>
                      <dt>{item.title}</dt>
                      <dd>{answers[item.id] ?? '—'}</dd>
                    </div>
                  ))}
                  <div className="mquiz__summary-row">
                    <dt>ФИО</dt>
                    <dd>{name.trim()}</dd>
                  </div>
                  <div className="mquiz__summary-row">
                    <dt>Телефон</dt>
                    <dd>{phoneE164(phone)}</dd>
                  </div>
                </dl>
                <Link className="btn btn-yellow" href="/catalog">
                  Перейти к проектам
                </Link>
              </div>
            ) : contacts ? (
              <form className="mquiz__form" onSubmit={submit} noValidate {...noAutofillFormProps}>
                <h2 className="mquiz__title" ref={heading} tabIndex={-1}>
                  {MODULAR_QUIZ_CONTACTS.title}
                </h2>

                <div className="mquiz__field">
                  <label className="mquiz__label" htmlFor="mquiz-name">ФИО</label>
                  <input
                    ref={nameField}
                    id="mquiz-name"
                    name="name"
                    type="text"
                    placeholder="Иван Петров"
                    {...noAutofillFieldProps}
                    value={name}
                    aria-invalid={errors.name || undefined}
                    aria-describedby={errors.name ? 'mquiz-name-error' : undefined}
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
                </div>
                {errors.name ? (
                  <p className="mquiz__error" id="mquiz-name-error" role="alert">
                    Укажите ФИО буквами
                  </p>
                ) : null}

                <div className="mquiz__field">
                  <label className="mquiz__label" htmlFor="mquiz-phone">Номер телефона</label>
                  <PhoneInput
                    ref={phoneField}
                    id="mquiz-phone"
                    name="phone"
                    placeholder={copy.phonePlaceholder}
                    {...noAutofillFieldProps}
                    value={phone}
                    aria-invalid={errors.phone || undefined}
                    aria-describedby={errors.phone ? 'mquiz-phone-error' : undefined}
                    onValueChange={setPhone}
                    onEdited={() => setErrors((prev) => ({ ...prev, phone: false }))}
                  />
                </div>
                {errors.phone ? (
                  <p className="mquiz__error" id="mquiz-phone-error" role="alert">
                    Введите номер полностью, с +7
                  </p>
                ) : null}

                <label className={errors.consent ? 'mquiz__consent is-invalid' : 'mquiz__consent'}>
                  <input
                    ref={consentField}
                    name="consent"
                    type="checkbox"
                    checked={consent}
                    aria-invalid={errors.consent || undefined}
                    aria-describedby={errors.consent ? 'mquiz-consent-error' : undefined}
                    onChange={(event) => {
                      setConsent(event.target.checked)
                      setErrors((prev) => ({ ...prev, consent: false }))
                    }}
                  />
                  <span>
                    {copy.consentPrefix}
                    <Link
                      href={copy.personalDataHref}
                      onClick={(event) => event.stopPropagation()}
                    >
                      {copy.consentLinkLabel}
                    </Link>
                  </span>
                </label>
                {errors.consent ? (
                  <p className="mquiz__error" id="mquiz-consent-error" role="alert">
                    Отметьте согласие на обработку персональных данных
                  </p>
                ) : null}

                <div className="mquiz__actions">
                  <button type="button" className="btn btn-outline-dark" onClick={goBack}>
                    Назад
                  </button>
                  <button className="btn btn-yellow mquiz__submit" type="submit" disabled={phase === 'sending'}>
                    {phase === 'sending' ? 'Проверяем' : 'Оставить заявку'}
                  </button>
                </div>
                <p className="mquiz__note">
                  Это тестовый маршрут: заявка никуда не отправится.
                </p>
              </form>
            ) : question ? (
              <form className="mquiz__form" onSubmit={next} noValidate>
                <h2 className="mquiz__title" ref={heading} tabIndex={-1}>
                  {step + 1}. {question.title}
                </h2>
                <fieldset
                  className="mquiz__options"
                  ref={options}
                  aria-describedby={errors.question ? 'mquiz-question-error' : undefined}
                >
                  <legend className="visually-hidden">{question.title}</legend>
                  {question.options.map((option) => (
                    <label className="mquiz__option" key={option}>
                      <input
                        type="radio"
                        name={question.id}
                        value={option}
                        checked={answers[question.id] === option}
                        onChange={() => {
                          setAnswers((prev) => ({ ...prev, [question.id]: option }))
                          setErrors((prev) => ({ ...prev, question: false }))
                        }}
                      />
                      <span>{option}</span>
                    </label>
                  ))}
                </fieldset>
                {errors.question ? (
                  <p className="mquiz__error" id="mquiz-question-error" role="alert">
                    Выберите вариант ответа
                  </p>
                ) : null}
                <div className="mquiz__actions">
                  {step > 0 ? (
                    <button type="button" className="btn btn-outline-dark" onClick={goBack}>
                      Назад
                    </button>
                  ) : null}
                  <button className="btn btn-yellow" type="submit">
                    Далее
                  </button>
                </div>
              </form>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  )
}
