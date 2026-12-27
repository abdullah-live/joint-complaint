import type { Locale } from './schemas';

export const TEMPLATE_KEYS = ['landlord', 'heating', 'damp', 'charges', 'noise', 'authority', 'education', 'workplace'] as const;
export type TemplateKey = (typeof TEMPLATE_KEYS)[number];
type Template = { name: string; subject: string; letter: string };

/** Starting points. The parts in [brackets] are for the organiser to replace. */
export const templates: Record<Locale, Record<TemplateKey, Template>> = {
  de: {
    landlord: {
      name: 'Hausverwaltung oder Vermieter',
      subject: 'Wiederkehrende Mängel in unserem Wohngebäude',
      letter: `Sehr geehrte Damen und Herren,

wir, die unterzeichnenden Bewohnerinnen und Bewohner, möchten Sie auf ein anhaltendes Problem in unserem Gebäude aufmerksam machen: [Problem kurz beschreiben].

Das Problem besteht seit [Datum oder Zeitraum] und tritt [wie häufig] auf. Für uns hat das folgende Auswirkungen: [Auswirkungen beschreiben].

Wir bitten Sie, die Situation zu prüfen und geeignete Maßnahmen zu ergreifen, zum Beispiel [gewünschte Maßnahme].

Bitte bestätigen Sie uns den Eingang dieses Schreibens und teilen Sie uns bis zum [Datum] mit, wie Sie weiter vorgehen werden. Für Rückfragen stehen wir Ihnen gern zur Verfügung.

Mit freundlichen Grüßen
Die Unterzeichnenden`,
    },
    authority: {
      name: 'Stadt oder Behörde',
      subject: 'Gemeinsame Beschwerde über [Thema]',
      letter: `Sehr geehrte Damen und Herren,

wir, die Unterzeichnenden, wenden uns gemeinsam an Sie, weil [Anliegen in einem Satz].

Konkret geht es um Folgendes: [Ort, Zeitraum und Sachverhalt beschreiben]. Betroffen sind [wer ist betroffen].

Bereits unternommen wurde: [frühere Meldungen mit Datum oder Aktenzeichen, falls vorhanden].

Wir bitten Sie, den Sachverhalt zu prüfen und [gewünschte Maßnahme] zu veranlassen. Bitte teilen Sie uns mit, wer für unser Anliegen zuständig ist und wann wir mit einer Antwort rechnen können.

Mit freundlichen Grüßen
Die Unterzeichnenden`,
    },
    noise: {
      name: 'Lärmbelästigung',
      subject: 'Anhaltende Lärmbelästigung',
      letter: `Sehr geehrte Damen und Herren,

wir, die Unterzeichnenden, sind regelmäßig von Lärm durch [Quelle] betroffen.

Der Lärm tritt vor allem [Wochentage und Uhrzeiten] auf und besteht seit [Zeitraum]. Er beeinträchtigt unter anderem [Schlaf, Arbeit, Erholung].

Wir bitten Sie, die Situation zu prüfen und auf die Einhaltung der geltenden Ruhezeiten hinzuwirken. Auf Wunsch stellen wir Ihnen ein Lärmprotokoll zur Verfügung.

Über eine Rückmeldung bis zum [Datum] würden wir uns freuen.

Mit freundlichen Grüßen
Die Unterzeichnenden`,
    },
    heating: {
      name: 'Heizung oder Warmwasser',
      subject: 'Heizung und Warmwasser fallen aus',
      letter: `Sehr geehrte Damen und Herren,

in unserem Gebäude funktionieren Heizung oder Warmwasser nicht zuverlässig. Das Problem besteht seit [Datum] und tritt [wie häufig] auf.

Betroffen sind [welche Wohnungen oder Gebäudeteile]. Gemeldet haben wir es bereits am [Datum der Meldung].

Wir bitten Sie, die Anlage kurzfristig prüfen und reparieren zu lassen. Bitte teilen Sie uns bis zum [Datum] mit, wann die Reparatur abgeschlossen ist.

Mit freundlichen Grüßen
Die Unterzeichnenden`,
    },
    damp: {
      name: 'Feuchtigkeit, Schimmel oder Wasserschaden',
      subject: 'Feuchtigkeit und Schimmel in unserem Gebäude',
      letter: `Sehr geehrte Damen und Herren,

in unserem Gebäude gibt es [Feuchtigkeit, Schimmel oder einen Wasserschaden] in [betroffene Räume oder Bereiche].

Zuerst bemerkt haben wir das am [Datum]. Seitdem [wie sich der Schaden entwickelt hat].

Wir bitten Sie, die Ursache fachkundig untersuchen und den Schaden beheben zu lassen. Bitte nennen Sie uns bis zum [Datum] einen Termin für die Besichtigung.

Mit freundlichen Grüßen
Die Unterzeichnenden`,
    },
    charges: {
      name: 'Nebenkostenabrechnung',
      subject: 'Fragen zur Nebenkostenabrechnung [Jahr]',
      letter: `Sehr geehrte Damen und Herren,

wir haben die Nebenkostenabrechnung für [Jahr] erhalten und können folgende Punkte nicht nachvollziehen: [Positionen und Beträge nennen].

Wir bitten Sie, uns diese Punkte zu erläutern und uns Einsicht in die zugehörigen Belege zu ermöglichen.

Bitte antworten Sie uns bis zum [Datum] und schlagen Sie einen Termin für die Einsicht vor.

Mit freundlichen Grüßen
Die Unterzeichnenden`,
    },
    education: {
      name: 'Schule oder Hochschule',
      subject: 'Gemeinsames Anliegen zu [Kurs, Prüfung oder Einrichtung]',
      letter: `Sehr geehrte Damen und Herren,

wir, die Unterzeichnenden, sind [Studierende, Schülerinnen und Schüler oder Eltern] und wenden uns gemeinsam an Sie, weil [Anliegen in einem Satz].

Konkret geht es um Folgendes: [Zeitraum und Sachverhalt beschreiben]. Das hat für uns folgende Auswirkungen: [Auswirkungen beschreiben].

Wir bitten Sie, [gewünschte Maßnahme]. Gern besprechen wir das Anliegen auch persönlich. Über eine Antwort bis zum [Datum] würden wir uns freuen.

Mit freundlichen Grüßen
Die Unterzeichnenden`,
    },
    workplace: {
      name: 'Arbeitsplatz',
      subject: 'Gemeinsames Anliegen zu unseren Arbeitsbedingungen',
      letter: `Sehr geehrte Damen und Herren,

wir, die Unterzeichnenden, möchten Sie auf ein Problem an unserem Arbeitsplatz hinweisen: [Problem kurz beschreiben].

Es besteht seit [Zeitraum] und wirkt sich so auf unsere Arbeit aus: [Auswirkungen beschreiben].

Wir bitten Sie, [gewünschte Maßnahme], und schlagen dafür ein gemeinsames Gespräch vor. Bitte geben Sie uns bis zum [Datum] eine Rückmeldung.

Mit freundlichen Grüßen
Die Unterzeichnenden`,
    },
  },
  en: {
    landlord: {
      name: 'Landlord or property manager',
      subject: 'Recurring problems in our building',
      letter: `Dear Sir or Madam,

We, the undersigned residents, are writing about an ongoing problem in our building: [describe the problem briefly].

It has existed since [date or period] and occurs [how often]. It affects us as follows: [describe the effects].

We ask you to look into this and to take suitable action, for example [the action you want].

Please confirm that you have received this letter and tell us by [date] how you plan to proceed. We are happy to answer any questions.

Yours faithfully,
The undersigned`,
    },
    authority: {
      name: 'City or public authority',
      subject: 'Joint complaint about [topic]',
      letter: `Dear Sir or Madam,

We, the undersigned, are writing to you together because [your concern in one sentence].

The facts are as follows: [describe the place, period and situation]. The people affected are [who is affected].

What has been done so far: [earlier reports with dates or reference numbers, if any].

We ask you to examine this matter and to arrange [the action you want]. Please tell us who is responsible for our concern and when we can expect an answer.

Yours faithfully,
The undersigned`,
    },
    noise: {
      name: 'Noise',
      subject: 'Ongoing noise disturbance',
      letter: `Dear Sir or Madam,

We, the undersigned, are regularly disturbed by noise from [source].

It occurs mainly on [days and times] and has continued since [period]. Among other things, it affects our [sleep, work, rest].

We ask you to look into this and to make sure that the applicable quiet hours are respected. We can provide a noise log on request.

We would appreciate a reply by [date].

Yours faithfully,
The undersigned`,
    },
    heating: {
      name: 'Heating or hot water',
      subject: 'Heating and hot water failures',
      letter: `Dear Sir or Madam,

The heating or hot water in our building does not work reliably. The problem has existed since [date] and occurs [how often].

It affects [which flats or parts of the building]. We already reported it on [date of the report].

We ask you to have the system inspected and repaired soon. Please tell us by [date] when the repair will be completed.

Yours faithfully,
The undersigned`,
    },
    damp: {
      name: 'Damp, mould or water damage',
      subject: 'Damp and mould in our building',
      letter: `Dear Sir or Madam,

There is [damp, mould or water damage] in our building, in [affected rooms or areas].

We first noticed it on [date]. Since then, [how the damage has developed].

We ask you to have the cause examined by a specialist and the damage repaired. Please give us a date for the inspection by [date].

Yours faithfully,
The undersigned`,
    },
    charges: {
      name: 'Service charges',
      subject: 'Questions about the service charge statement for [year]',
      letter: `Dear Sir or Madam,

We have received the service charge statement for [year] and cannot follow these items: [name the items and amounts].

We ask you to explain them and to let us see the related receipts.

Please reply by [date] and suggest an appointment for viewing them.

Yours faithfully,
The undersigned`,
    },
    education: {
      name: 'School or university',
      subject: 'Joint concern about [course, exam or facility]',
      letter: `Dear Sir or Madam,

We, the undersigned, are [students, pupils or parents] and are writing to you together because [your concern in one sentence].

The facts are as follows: [describe the period and situation]. It affects us in this way: [describe the effects].

We ask you to [the action you want]. We would also be glad to discuss this in person. We would appreciate a reply by [date].

Yours faithfully,
The undersigned`,
    },
    workplace: {
      name: 'Workplace',
      subject: 'Joint concern about our working conditions',
      letter: `Dear Sir or Madam,

We, the undersigned, would like to draw your attention to a problem at our workplace: [describe the problem briefly].

It has existed since [period] and affects our work as follows: [describe the effects].

We ask you to [the action you want] and suggest a meeting to discuss it. Please get back to us by [date].

Yours faithfully,
The undersigned`,
    },
  },
};
