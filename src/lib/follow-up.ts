import type { Locale } from './schemas';

type Facts = { subject: string; sentOn: string; signatures: number; unresolved: boolean };

/** Starting text for a follow-up letter. The [brackets] must be replaced before it can be published. */
export function followUpText(lang: Locale, f: Facts): { subject: string; letter: string } {
  if (lang === 'de') {
    return {
      subject: `Nachfrage: ${f.subject}`.slice(0, 150).trim(),
      letter: `Sehr geehrte Damen und Herren,

am ${f.sentOn} haben wir Ihnen unsere gemeinsame Beschwerde „${f.subject}“ mit ${f.signatures === 1 ? 'einer Unterschrift' : `${f.signatures} Unterschriften`} gesendet.

${f.unresolved ? 'Das Problem ist weiterhin nicht gelöst.' : 'Eine Antwort haben wir bisher nicht erhalten.'}

[Beschreiben, was seitdem passiert ist.]

Wir bitten Sie erneut, [gewünschte Maßnahme]. Bitte antworten Sie uns bis zum [Datum].

Mit freundlichen Grüßen
Die Unterzeichnenden`,
    };
  }
  return {
    subject: `Follow-up: ${f.subject}`.slice(0, 150).trim(),
    letter: `Dear Sir or Madam,

On ${f.sentOn} we sent you our joint complaint "${f.subject}" with ${f.signatures === 1 ? 'one signature' : `${f.signatures} signatures`}.

${f.unresolved ? 'The problem has still not been solved.' : 'We have not received a reply so far.'}

[Describe what has happened since then.]

We ask you again to [the action you want]. Please reply by [date].

Yours faithfully,
The undersigned`,
  };
}
