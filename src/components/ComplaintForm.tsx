'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { send, useLocale, useMessages } from '@/lib/client';
import {
  hasPlaceholders, LETTER_LANGUAGE_KEYS, LETTER_LANGUAGES, MAX_GOAL, MAX_TRANSLATIONS, type ComplaintInput, type LetterLanguage,
} from '@/lib/schemas';
import { TEMPLATE_KEYS, templates, type TemplateKey } from '@/lib/templates';
import { cleanLine } from '@/lib/text';
import { Icon } from './Icon';

const REQUIRED = ['subject', 'recipient', 'place', 'letter', 'organiser', 'contact'] as const;

type Props = { id?: string; initial?: ComplaintInput; minDate: string; maxDate: string };

export function ComplaintForm({ id, initial, minDate, maxDate }: Props) {
  const { form: t, admin, errors } = useMessages();
  const locale = useLocale();
  const router = useRouter();
  const [value, setValue] = useState<ComplaintInput>(
    initial ?? { lang: locale, subject: '', recipient: '', place: '', letter: '', organiser: '', contact: '', deadline: null, goal: null, translations: [] },
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // Required fields that contain only spaces, which the browser's own check accepts
  const [blank, setBlank] = useState<string[]>([]);
  const set = (change: Partial<ComplaintInput>) => {
    setValue((v) => ({ ...v, ...change }));
    setBlank((fields) => fields.filter((f) => !(f in change)));
  };
  const blankProps = (name: string, hint?: string) => ({
    'aria-invalid': blank.includes(name),
    'aria-describedby': hint ? `${name}-hint ${name}-error` : `${name}-error`,
  });
  const blankError = (name: string) => <p id={`${name}-error`} className="error" role="alert">{blank.includes(name) && t.blank}</p>;

  const field = (name: 'subject' | 'place' | 'organiser' | 'contact', max: number, hint?: string) => (
    <div className="field">
      <label htmlFor={name}>{t[name]}</label>
      <input id={name} value={value[name]} maxLength={max} required minLength={2}
        {...blankProps(name, hint)} onChange={(e) => set({ [name]: e.target.value })} />
      {blankError(name)}
      {hint && <small id={`${name}-hint`}>{hint}</small>}
    </div>
  );

  function applyTemplate(key: TemplateKey) {
    if ((value.subject || value.letter) && !confirm(t.overwrite)) return;
    const { subject, letter } = templates[value.lang][key];
    set({ subject, letter });
  }

  const free = LETTER_LANGUAGE_KEYS.filter((l) => l !== value.lang && !value.translations.some((tr) => tr.lang === l));
  const translate = (lang: LetterLanguage, change: { subject?: string; letter?: string }) =>
    setValue((v) => ({ ...v, translations: v.translations.map((tr) => (tr.lang === lang ? { ...tr, ...change } : tr)) }));

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError('');
    const empty = REQUIRED.filter((name) => !cleanLine(value[name]));
    setBlank(empty);
    if (empty[0]) return document.getElementById(empty[0])?.focus();
    setBusy(true);
    const answer = await send<{ id?: string }>(id ? `/api/complaints/${id}` : '/api/complaints', id ? 'PUT' : 'POST', value);
    if (answer.ok) {
      router.push(`/admin/complaints/${id ?? answer.data.id}`);
      return router.refresh();
    }
    setBusy(false);
    setError(errors[answer.code]);
  }

  return (
    <div className="narrow">
      <Link className="back" href="/admin"><Icon name="back" />{admin.back}</Link>
      <h1 className="top">{id ? t.edit : t.create}</h1>
      <form className="panel" method="post" onSubmit={submit}>
      <div className="columns">
        <div className="field">
          <label htmlFor="lang">{t.lang}</label>
          <select id="lang" value={value.lang} onChange={(e) => {
            const lang = e.target.value as ComplaintInput['lang'];
            if (value.translations.some((tr) => tr.lang === lang)) return setError(t.languageTaken);
            set({ lang });
          }}>
            <option value="de">Deutsch</option>
            <option value="en">English</option>
          </select>
        </div>
        <div className="field">
          <label htmlFor="template">{t.template}</label>
          <select id="template" value="" onChange={(e) => applyTemplate(e.target.value as TemplateKey)}>
            <option value="" disabled>{t.choose}</option>
            {TEMPLATE_KEYS.map((key) => <option key={key} value={key}>{templates[value.lang][key].name}</option>)}
          </select>
        </div>
      </div>
      <hr />
      {field('subject', 150)}
      <div className="field">
        <label htmlFor="recipient">{t.recipient}</label>
        <textarea id="recipient" rows={3} value={value.recipient} maxLength={400} required {...blankProps('recipient')} onChange={(e) => set({ recipient: e.target.value })} />
        {blankError('recipient')}
      </div>
      {field('place', 150)}
      <div className="field">
        <label htmlFor="letter">{t.letter}</label>
        <textarea id="letter" rows={16} value={value.letter} minLength={20} maxLength={10000} required placeholder={t.letterExample} {...blankProps('letter')} onChange={(e) => set({ letter: e.target.value })} />
        {blankError('letter')}
        {hasPlaceholders(value) && <p className="notice">{t.brackets}</p>}
      </div>
      {field('organiser', 120, t.organiserHint)}
      {field('contact', 200, t.contactHint)}
      <div className="columns pair">
        <div className="field">
          <label htmlFor="deadline">{t.deadline}</label>
          <input id="deadline" type="date" min={minDate} max={maxDate} value={value.deadline ?? ''} onChange={(e) => set({ deadline: e.target.value || null })} />
        </div>
        <div className="field">
          <label htmlFor="goal">{t.goal}</label>
          <input id="goal" type="number" inputMode="numeric" min={2} max={MAX_GOAL} step={1} value={value.goal ?? ''}
            aria-describedby="goal-hint" onChange={(e) => set({ goal: e.target.value ? Number(e.target.value) : null })} />
          <small id="goal-hint">{t.goalHint}</small>
        </div>
      </div>
      <hr />
      <h2>{t.translations}</h2>
      <p className="sub">{t.translationsText}</p>
      {value.translations.map((tr) => (
        <fieldset key={tr.lang}>
          <legend lang={tr.lang}>{LETTER_LANGUAGES[tr.lang]}</legend>
          <label htmlFor={`subject-${tr.lang}`}>{t.subject}</label>
          <input id={`subject-${tr.lang}`} lang={tr.lang} value={tr.subject} minLength={3} maxLength={150} required
            onChange={(e) => translate(tr.lang, { subject: e.target.value })} />
          <label htmlFor={`letter-${tr.lang}`}>{t.letter}</label>
          <textarea id={`letter-${tr.lang}`} lang={tr.lang} rows={10} value={tr.letter} minLength={20} maxLength={10000} required
            onChange={(e) => translate(tr.lang, { letter: e.target.value })} />
          <button type="button" className="action danger" onClick={() => {
            if ((tr.subject || tr.letter) && !confirm(t.removeTranslationConfirm)) return;
            set({ translations: value.translations.filter((other) => other.lang !== tr.lang) });
          }}><Icon name="trash" />{t.removeTranslation}</button>
        </fieldset>
      ))}
      {value.translations.length < MAX_TRANSLATIONS && (
        <div className="field">
          <label htmlFor="add-language">{t.addTranslation}</label>
          <select id="add-language" value="" onChange={(e) => set({ translations: [...value.translations, { lang: e.target.value as LetterLanguage, subject: '', letter: '' }] })}>
            <option value="" disabled>{t.choose}</option>
            {free.map((l) => <option key={l} value={l} lang={l}>{LETTER_LANGUAGES[l]}</option>)}
          </select>
        </div>
      )}
      <p className="error" role="alert">{error}</p>
      <hr />
      <div className="row">
        <Link className="action" href={id ? `/admin/complaints/${id}` : '/admin'}>{t.cancel}</Link>
        <button className="button" disabled={busy}>{busy ? t.saving : id ? t.save : t.saveDraft}</button>
      </div>
      </form>
    </div>
  );
}
