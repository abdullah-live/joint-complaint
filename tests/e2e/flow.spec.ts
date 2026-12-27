import type { Download } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { signaturePng } from '../helpers';
import { draw, expect, login, origin, publish, signature, test } from './fixtures';

test('write, share, sign, flag, withdraw, export and delete', async ({ page, browser, baseURL }, info) => {
  const subject = `Parcel theft ${info.project.name} ${Date.now()}`;
  page.on('dialog', (d) => d.accept());

  // The organiser signs in and writes a complaint from a template.
  await page.goto('/admin');
  await expect(page).toHaveURL(/\/admin\/login$/);
  await page.getByLabel('Password').fill(process.env.E2E_PASSWORD!);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await page.getByRole('link', { name: 'New complaint' }).click();
  await page.getByLabel('Start from a template').selectOption('landlord');
  await expect(page.getByText('still contains [placeholders]')).toBeVisible();
  await page.getByLabel('Subject').fill(subject);
  await page.getByLabel('Recipient').fill('Example Housing Ltd\n1 Sample Road');
  await page.getByLabel('Place').fill('Sample Street 1');
  await page.getByLabel('Letter', { exact: true }).fill('Dear Sir or Madam,\n\nParcels keep disappearing from the hall.');
  await page.getByLabel('Submitted by').fill('Residents of Sample Street 1');
  await page.getByLabel('Contact for privacy').fill('privacy@example.org');
  await page.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByRole('heading', { name: subject, level: 1 })).toBeVisible();
  await expect(page.getByText('Draft', { exact: true })).toBeVisible();
  const previewLink = page.getByRole('link', { name: 'Preview' });
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/draft-${info.project.name}.png`, fullPage: true });
  const previewPath = await previewLink.getAttribute('href');
  expect((await (await browser.newContext({ baseURL })).request.get(previewPath!)).status()).toBe(404);
  await page.getByRole('button', { name: 'Publish complaint' }).click();
  await expect(page.getByText('Published', { exact: true })).toBeVisible();
  const link = await page.getByRole('textbox', { name: 'Share the letter' }).inputValue();

  // A neighbour without any session signs.
  const visitor = await browser.newContext({ ...info.project.use, extraHTTPHeaders: { 'x-test-ip': `sign-${subject}` } });
  const guest = await visitor.newPage();
  const violations: string[] = [];
  guest.on('console', (m) => m.type() === 'error' && violations.push(m.text()));
  await guest.goto(link);
  await expect(guest.getByText('Parcels keep disappearing')).toBeVisible();
  await guest.getByRole('button', { name: 'Sign complaint' }).click();
  await expect(guest.getByText('Please fill in your name')).toBeVisible();
  await guest.getByLabel('Full name').fill('Şule Müßig');
  await guest.getByLabel('Address or apartment').fill('Flat 4');
  await draw(guest);
  await guest.getByRole('checkbox').check();
  if (process.env.SHOTS) await guest.screenshot({ path: `${process.env.SHOTS}/sign-${info.project.name}.png`, fullPage: true });
  await guest.getByRole('button', { name: 'Sign complaint' }).click();
  await expect(guest.getByText('Your signature has been saved')).toBeVisible();
  await expect(guest.getByText('1 person has signed.')).toBeVisible();
  const withdrawUrl = await guest.getByRole('textbox').inputValue();

  // The same person signs again: accepted, but only the organiser sees the hint.
  const slug = link.split('/').at(-1);
  const again = await visitor.request.post(`/api/sign/${slug}`, { headers: origin(baseURL), data: signature({ name: 'sule müssig', unit: 'flat 4' }) });
  expect(await again.json()).toEqual({ ok: true, token: expect.any(String) });
  await page.reload();
  await expect(page.getByText('Possible duplicate')).toHaveCount(2);
  await expect(page.getByText('photos are locked')).toBeVisible();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/manage-${info.project.name}.png`, fullPage: true });

  // Notice to hang up
  const [noticeFile] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download notice' }).click()]);
  expect(noticeFile.suggestedFilename()).toMatch(/-QR\.pdf$/);
  if (process.env.SHOTS) await noticeFile.saveAs(`${process.env.SHOTS}/notice-${info.project.name}.pdf`);

  // PDF with room for signatures on paper
  await page.getByLabel('Blank lines').fill('101');
  await page.getByRole('button', { name: 'Download PDF' }).click();
  expect(await page.getByLabel('Blank lines').evaluate((e: HTMLInputElement) => e.validity.rangeOverflow)).toBe(true);
  await page.getByLabel('Blank lines').fill('5');
  const [download] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download PDF' }).click()]);
  expect(download.suggestedFilename()).toMatch(/^Parcel-theft-.*\.pdf$/);
  expect(readFileSync(await download.path()).subarray(0, 5).toString()).toBe('%PDF-');
  if (process.env.SHOTS) await download.saveAs(`${process.env.SHOTS}/export-${info.project.name}.pdf`);

  // The neighbour withdraws with the private link.
  await guest.goto('about:blank');
  await guest.goto(withdrawUrl);
  await guest.getByRole('button', { name: 'Delete my signature' }).click();
  await expect(guest.getByText('Your signature has been deleted')).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'Signatures 01' })).toBeVisible();

  // The organiser removes the other entry, stops collecting, then deletes everything.
  await page.getByRole('button', { name: /^Delete: / }).click();
  await expect(page.getByRole('heading', { name: 'Signatures 00' })).toBeVisible();
  await page.getByRole('button', { name: 'Stop collecting' }).click();
  await expect(page.getByRole('button', { name: 'Collect again' })).toBeVisible();
  await guest.goto(link);
  await expect(guest.getByText('no longer accepts signatures')).toBeVisible();
  await page.getByRole('button', { name: 'Delete complaint' }).click();
  await page.getByLabel('To confirm').fill('something else');
  await page.getByRole('button', { name: 'Delete permanently' }).click();
  await expect(page.getByText('The subject does not match')).toBeVisible();
  if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/delete-${info.project.name}.png` });
  await page.getByLabel('To confirm').fill(subject);
  await page.getByRole('button', { name: 'Delete permanently' }).click();
  await expect(page.getByRole('heading', { name: 'All complaints' })).toBeVisible();
  expect((await guest.goto(link))?.status()).toBe(404);
  expect(violations.filter((v) => !v.includes('404'))).toEqual([]);
  await visitor.close();
});

test('goal, photo, translation, confirmation, status and follow-up', async ({ page, browser, baseURL }, info) => {
  const shot = async (p: typeof page, name: string) => {
    if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/${name}-${info.project.name}.png`, fullPage: true });
  };
  page.on('dialog', (d) => d.accept());
  const { id, slug } = await publish(page.request, baseURL, { subject: 'Restore the heating', goal: 3 });

  // The organiser adds a translation and a photo while nobody has signed.
  await page.goto(`/admin/complaints/${id}/edit`);
  await page.getByLabel('Add a language').selectOption('uk');
  const ukrainian = page.getByRole('group', { name: 'Українська' });
  await ukrainian.getByLabel('Subject').fill('Полагодьте опалення');
  await ukrainian.getByLabel('Letter').fill('Опалення в будинку не працює вже кілька тижнів.');
  await shot(page, 'form');
  await page.getByRole('button', { name: 'Save changes' }).click();
  await expect(page.getByRole('heading', { name: 'Photos' })).toBeVisible();
  await page.getByLabel('Photo', { exact: true }).setInputFiles({ name: 'note.txt', mimeType: 'image/png', buffer: Buffer.from('no picture') });
  await page.getByLabel('What does it show?').fill('Cold radiator, flat 3');
  await page.getByRole('button', { name: 'Add photo' }).click();
  await expect(page.getByText('This picture could not be used')).toBeVisible();
  await page.getByLabel('Photo', { exact: true }).setInputFiles({ name: 'radiator.png', mimeType: 'image/png', buffer: signaturePng({ width: 2000, height: 1200 }) });
  await expect(page.locator('.picker')).toContainText('radiator.png');
  await expect(page.locator('.picker img')).toBeVisible();
  await shot(page, 'picker');
  await page.getByRole('button', { name: 'Add photo' }).click();
  await expect(page.getByRole('button', { name: 'Delete: Cold radiator' })).toBeVisible();
  await expect(page.locator('.picker')).toContainText('Choose a photo');
  await shot(page, 'picker-empty');

  // A neighbour reads, signs and downloads a confirmation.
  const visitor = await browser.newContext({ ...info.project.use, extraHTTPHeaders: { 'x-test-ip': `extra-${id}` } });
  const guest = await visitor.newPage();
  await guest.goto(`/c/${slug}`);
  await expect(guest.getByText('0 of 3 signatures')).toBeVisible();
  await expect(guest.getByRole('heading', { name: 'Enclosed photos' })).toBeVisible();
  await expect(guest.locator('article img')).toHaveCount(0);
  const photo = guest.getByRole('img', { name: 'Cold radiator, flat 3' });
  await photo.scrollIntoViewIfNeeded();
  await expect.poll(() => photo.evaluate((e: HTMLImageElement) => e.naturalWidth)).toBe(1600);
  await guest.getByText('Українська', { exact: true }).click();
  await expect(guest.getByText('You sign the letter in English')).toBeVisible();
  await expect(guest.locator('details .letter')).toBeVisible();
  await shot(guest, 'sign-extra');
  await guest.getByLabel('Full name').fill('Ann Lee');
  await guest.getByLabel('Address or apartment').fill('Flat 4');
  await draw(guest);
  await guest.getByRole('checkbox').check();
  await guest.getByRole('button', { name: 'Sign complaint' }).click();
  await expect(guest.getByText('1 of 3 signatures')).toBeVisible();
  await expect(guest.getByText('2 more needed')).toBeVisible();
  const [receipt] = await Promise.all([guest.waitForEvent('download'), guest.getByRole('button', { name: 'Download confirmation' }).click()]);
  expect(receipt.suggestedFilename()).toBe('Restore-the-heating-confirmation.pdf');
  if (process.env.SHOTS) await receipt.saveAs(`${process.env.SHOTS}/receipt-${info.project.name}.pdf`);
  await shot(guest, 'signed-extra');

  // Photos are locked now. The notice shows a headline and the PDF contains the photo.
  await page.reload();
  await expect(page.getByRole('button', { name: 'Add photo' })).toHaveCount(0);
  await page.getByLabel('Headline').fill('Is your heating not working either?');
  const [notice] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download notice' }).click()]);
  if (process.env.SHOTS) await notice.saveAs(`${process.env.SHOTS}/notice-extra-${info.project.name}.pdf`);
  const [pdf] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download PDF' }).click()]);
  expect(readFileSync(await pdf.path()).includes('/DCTDecode')).toBe(true);
  if (process.env.SHOTS) await pdf.saveAs(`${process.env.SHOTS}/letter-extra-${info.project.name}.pdf`);
  await shot(page, 'open-extra');

  // Sent, not resolved, follow-up.
  await page.getByRole('button', { name: 'Stop collecting' }).click();
  await expect(page.getByText('Ready to send', { exact: true })).toBeVisible();
  await shot(page, 'ready');
  await page.getByRole('button', { name: 'Mark as sent' }).click();
  await expect(page.getByText('Awaiting reply', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Collect again' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Mark as not resolved' }).click();
  await expect(page.getByText('Not resolved', { exact: true })).toBeVisible();
  await shot(page, 'unresolved');
  await guest.goto(`/c/${slug}`);
  await expect(guest.getByText('Sent to the recipient on')).toContainText('Not resolved');
  await shot(guest, 'status');
  await page.getByRole('button', { name: 'Write follow-up letter' }).click();
  await expect(page.getByLabel('Subject')).toHaveValue('Follow-up: Restore the heating');
  await expect(page.getByText('still contains [placeholders]')).toBeVisible();
  await page.goto(`/admin/complaints/${id}`);
  await page.getByRole('link', { name: 'Follow-up: Restore the heating' }).click();
  await expect(page.getByText('Follow-up to:')).toBeVisible();
  await visitor.close();
});

test('asks for Latin letters and keeps everything else', async ({ page, browser, baseURL }, info) => {
  const { slug } = await publish(page.request, baseURL);
  const visitor = await browser.newContext({ ...info.project.use, extraHTTPHeaders: { 'x-test-ip': `latin-${slug}` } });
  const guest = await visitor.newPage();
  await guest.goto(`/c/${slug}`);
  const [name, unit] = [guest.getByLabel('Full name'), guest.getByLabel('Address or apartment')];
  await name.fill('محمد علی');
  await unit.fill('王府 3');
  await draw(guest);
  await guest.getByRole('checkbox').check();
  await guest.getByRole('button', { name: 'Sign complaint' }).click();
  await expect(guest.getByText('Please write your name in Latin letters, as on your ID or rental contract.')).toBeVisible();
  await expect(guest.getByText('Please write your address in Latin letters.')).toBeVisible();
  await expect(name).toBeFocused();
  if (process.env.SHOTS) await guest.screenshot({ path: `${process.env.SHOTS}/letters-${info.project.name}.png`, fullPage: true });
  // Pasted text can carry an invisible direction mark. It must not block a correct name.
  await name.fill('\u200eMuhammad Ali');
  await expect(guest.getByText('as on your ID or rental contract')).toHaveCount(0);
  await unit.fill('Königstraße 3');
  await guest.getByRole('button', { name: 'Sign complaint' }).click();
  await expect(guest.getByText('Your signature has been saved')).toBeVisible();
  await visitor.close();
});

test('brings the confirmation and the private link into view, with keyboard focus', async ({ page, baseURL }, info) => {
  const sizes = info.project.name === 'phone' ? [null] : [{ width: 1396, height: 612 }, { width: 1920, height: 1080 }, { width: 768, height: 1024 }, { width: 700, height: 360 }];
  const { slug } = await publish(page.request, baseURL, { letter: 'The lift has been broken for months.\n\n'.repeat(40) });
  for (const size of sizes) {
    if (size) await page.setViewportSize(size);
    await page.goto(`/c/${slug}`);
    await page.getByLabel('Full name').fill('Ann Lee');
    await page.getByLabel('Address or apartment').fill('Flat 4');
    await draw(page);
    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: 'Sign complaint' }).click();
    const confirmation = page.getByRole('region', { name: 'Your signature has been saved.' });
    await expect(confirmation).toBeFocused();
    // Also after the page has updated the number of signatures
    await page.waitForLoadState('networkidle');
    await expect(confirmation.getByRole('heading')).toBeInViewport({ ratio: 1 });
    await expect(confirmation.getByRole('textbox')).toBeInViewport({ ratio: 1 });
    await expect(confirmation.getByRole('textbox')).toHaveValue(/\/withdraw#[\w-]{43}$/);
    await page.keyboard.press('Tab');
    await expect(confirmation.getByRole('textbox')).toBeFocused();
  }
});

test('shows an error on required fields that contain only spaces', async ({ page, baseURL }) => {
  await login(page.request, baseURL);
  await page.goto('/admin/new');
  const subject = page.getByLabel('Subject');
  await subject.fill('   ');
  await page.getByLabel('Recipient').fill('Example Housing Ltd');
  await page.getByLabel('Place the').fill('Sample Street 1');
  await page.getByLabel('Letter', { exact: true }).fill('The lift has been broken for months.');
  await page.getByLabel('Submitted by').fill('Residents');
  await page.getByLabel('Contact').fill('a@example.org');
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page.locator('#subject-error')).toHaveText('Please fill in this field.');
  await expect(subject).toBeFocused();
  await expect(subject).toHaveAttribute('aria-invalid', 'true');
  await expect(page.getByText('Please check your entries.')).toHaveCount(0);
  await subject.fill('Broken lift');
  await expect(page.locator('#subject-error')).toBeEmpty();
  await page.getByRole('button', { name: 'Save draft' }).click();
  await expect(page).toHaveURL(/\/admin\/complaints\/[a-f\d]{24}$/);
});

test('accepts names with special letters and shows them unchanged', async ({ page, baseURL }) => {
  const { id, slug } = await publish(page.request, baseURL);
  const names = ['Jörg Weiß', 'André Lefèvre', 'Şule Doğan', 'Łukasz Kučera', 'Erdős Győző'];
  for (const name of names) {
    await page.goto(`/c/${slug}`);
    await page.getByLabel('Full name').fill(name);
    await page.getByLabel('Address or apartment').fill('Flat 4');
    await draw(page);
    await page.getByRole('checkbox').check();
    await page.getByRole('button', { name: 'Sign complaint' }).click();
    await expect(page.getByText('Your signature has been saved')).toBeVisible();
  }
  await page.goto(`/admin/complaints/${id}`);
  for (const name of names) await expect(page.getByText(name, { exact: true })).toBeVisible();
  const [pdf] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download PDF' }).click()]);
  expect(readFileSync(await pdf.path()).length).toBeGreaterThan(10_000);
  if (process.env.SHOTS) await pdf.saveAs(`${process.env.SHOTS}/names.pdf`);
});

test('home page shows whether the organiser is signed in', async ({ page }, info) => {
  const top = page.getByRole('banner');
  const [start, signIn] = [page.getByRole('link', { name: 'Organiser sign in' }), top.getByRole('link', { name: 'Sign in' })];
  const [panel, topPanel] = [page.getByRole('link', { name: 'Go to my complaints' }), top.getByRole('link', { name: 'My complaints' })];
  const list = page.getByRole('heading', { name: 'All complaints' });
  await page.goto('/');
  await expect(signIn).toBeVisible();
  await expect(panel.or(topPanel)).toHaveCount(0);
  await start.click();
  await page.getByLabel('Password').fill(process.env.E2E_PASSWORD!);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(list).toBeVisible();
  // Both buttons lead to the list. Through the logo, the page is not loaded anew.
  for (const button of [panel, topPanel]) {
    await top.getByRole('link', { name: 'Joint Complaint' }).click();
    await expect(button).toBeVisible();
    await expect(start.or(signIn)).toHaveCount(0);
    await button.click();
    await expect(list).toBeVisible();
  }
  // On phones the home page has no room for "Sign out", but the list has.
  if (info.project.name === 'desktop') await top.getByRole('link', { name: 'Joint Complaint' }).click();
  await top.getByRole('button', { name: 'Sign out' }).click();
  await expect(start).toBeVisible();
  await expect(signIn).toBeVisible();
  await expect(panel.or(topPanel)).toHaveCount(0);
});

test('the signed-in home page fits small phones', async ({ page, baseURL }) => {
  await login(page.request, baseURL);
  await page.context().addCookies([{ name: 'lang', value: 'de', url: baseURL! }]);
  for (const width of [320, 360, 390, 600]) {
    await page.setViewportSize({ width, height: 640 });
    await page.goto('/');
    await expect(page.getByRole('link', { name: 'Meine Beschwerden' })).toBeInViewport({ ratio: 1 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/w${width}.png`, clip: { x: 0, y: 0, width, height: 330 } });
  }
});

test('privacy notice names the complaint, the contact and all eight points', async ({ page, baseURL }) => {
  const { slug } = await publish(page.request, baseURL, { contact: 'Mara Example, mara@example.org' });
  await page.goto(`/c/${slug}/privacy`);
  await expect(page.getByText('For the complaint “Broken lift”')).toBeVisible();
  await expect(page.locator('article section')).toHaveCount(8);
  await expect(page.getByText('Mara Example,')).toBeVisible();
  await expect(page.getByRole('link', { name: 'mara@example.org' })).toHaveAttribute('href', 'mailto:mara@example.org');
});

test('keeps umlauts and other German characters everywhere', async ({ page, browser, baseURL }, info) => {
  const save = async (download: Download, name: string) => {
    if (process.env.SHOTS) await download.saveAs(`${process.env.SHOTS}/umlaut-${name}-${info.project.name}.pdf`);
    return download.suggestedFilename();
  };
  const subject = 'Größere Schäden: Türöffner & Heizkörper überprüfen';
  const letter = 'Sehr geehrte Damen und Herren,\n\n„Ärger“ über Öl, Übermaß und STRAẞE – § 536 BGB, 20 m², 1.250,50 € und ½ Jahr … äöüß ÄÖÜẞ.\n\nMit freundlichen Grüßen';
  await login(page.request, baseURL);
  await page.goto('/admin/new');
  await page.getByLabel('Language of the letter').selectOption('de');
  // Some systems type "ü" as "u" plus separate dots. It must be stored as one letter.
  await page.getByLabel('Subject').fill(subject.normalize('NFD'));
  await page.getByLabel('Recipient').fill('Müller & Söhne Hausverwaltung GmbH\nKönigstraße 5\n99999 Köln');
  await page.getByLabel('Place the').fill('Weißdornstraße 7, Lübeck');
  await page.getByLabel('Letter', { exact: true }).fill(letter.normalize('NFD'));
  await page.getByLabel('Submitted by').fill('Bewohnerschaft Weißdornstraße');
  await page.getByLabel('Contact').fill('Jörg Groß, büro@example.org');
  await page.getByRole('button', { name: 'Save draft' }).click();
  await page.getByRole('button', { name: 'Publish complaint' }).click();
  await page.getByLabel('Headline').fill('Fällt Ihre Heizung auch ständig aus?'.normalize('NFD'));
  const url = (await page.getByRole('link', { name: 'View public page' }).getAttribute('href'))!;

  const visitor = await browser.newContext({ ...info.project.use, extraHTTPHeaders: { 'x-test-ip': `umlaut-${url}` } });
  const guest = await visitor.newPage();
  await guest.goto(new URL(url).pathname);
  await expect(guest.getByRole('heading', { level: 1 })).toHaveText(subject);
  expect(await guest.locator('.letter p').allTextContents()).toEqual(letter.split('\n\n'));
  await guest.getByLabel('Full name').fill('Jürgen Größmann-Çelik'.normalize('NFD'));
  await guest.getByLabel('Address or apartment').fill('Erdgeschoß, Tür 3');
  await draw(guest);
  await guest.getByRole('checkbox').check();
  await guest.getByRole('button', { name: 'Sign complaint' }).click();
  const [receipt] = await Promise.all([guest.waitForEvent('download'), guest.getByRole('button', { name: 'Download confirmation' }).click()]);
  expect(await save(receipt, 'receipt')).toBe('Größere-Schäden-Türöffner-Heizkörper-überprüfen-Bestaetigung.pdf');
  await visitor.close();

  const [notice] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download notice' }).click()]);
  await save(notice, 'notice');
  await page.reload();
  await expect(page.getByText('Jürgen Größmann-Çelik', { exact: true })).toBeVisible();
  await expect(page.getByText('Erdgeschoß, Tür 3', { exact: true })).toBeVisible();
  const [pdf] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Download PDF' }).click()]);
  expect(await save(pdf, 'letter')).toBe('Größere-Schäden-Türöffner-Heizkörper-überprüfen.pdf');
});

test('switches language, keeps the letter and fits the screen', async ({ page, request, baseURL }) => {
  const { slug } = await publish(request, baseURL);
  await page.goto(`/c/${slug}`);
  await page.getByRole('button', { name: 'Deutsch' }).click();
  await expect(page.getByRole('heading', { name: 'Hier unterschreiben' })).toBeVisible();
  await expect(page.locator('html')).toHaveAttribute('lang', 'de');
  await expect(page.getByRole('heading', { name: 'Broken lift' })).toHaveAttribute('lang', 'en');
  for (const path of [`/c/${slug}`, `/c/${slug}/privacy`, '/', '/admin/login', '/withdraw']) {
    await page.goto(path);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth), path).toBeLessThanOrEqual(0);
  }
});

test('stops at the maximum number of signatures and says so', async ({ page, baseURL }) => {
  const { id, slug } = await publish(page.request, baseURL);
  // One less than the MAX_SIGNATURES of server.mjs
  const others = { ...origin(baseURL), 'x-test-ip': `11.${Array.from({ length: 3 }, () => Math.floor(Math.random() * 256)).join('.')}` };
  const add = async () => (await page.request.post(`/api/sign/${slug}`, { headers: others, data: signature() })).status();
  for (let i = 0; i < 30; i++) expect(await add()).toBe(201);
  await page.goto(`/c/${slug}`);
  await page.getByLabel('Full name').fill('Last Signer');
  await page.getByLabel('Address or apartment').fill('Flat 9');
  await draw(page);
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Sign complaint' }).click();
  // The last signer keeps the withdrawal link, also after the page has updated itself.
  await expect(page.getByText('31 people have signed.')).toBeVisible();
  await expect(page.locator('.copy input')).toHaveValue(/\/withdraw#[\w-]{43}$/);
  await page.reload();
  await expect(page.getByText('has reached its maximum number of signatures')).toBeVisible();
  await expect(page.getByLabel('Full name')).toHaveCount(0);
  const refused = await page.request.post(`/api/sign/${slug}`, { headers: origin(baseURL), data: signature() });
  expect([refused.status(), (await refused.json()).error]).toEqual([409, 'full']);
  await page.goto(`/admin/complaints/${id}`);
  await expect(page.getByText('The limit of 31 signatures is reached')).toBeVisible();
});

test('accepts a very ornate signature by making it smaller', async ({ page, baseURL }, info) => {
  test.skip(info.project.name !== 'desktop');
  await page.setViewportSize({ width: 850, height: 900 });
  const { slug } = await publish(page.request, baseURL);
  await page.goto(`/c/${slug}`);
  await page.getByLabel('Full name').fill('Ornate Signer');
  await page.getByLabel('Address or apartment').fill('Flat 1');
  const pad = page.getByRole('img', { name: 'Signature' });
  await pad.scrollIntoViewIfNeeded();
  const box = (await pad.boundingBox())!;
  for (let k = 0; k < 6; k++) {
    for (let i = 0; i <= 90; i++) {
      await page.mouse.move(box.x + 10 + (i / 90) * (box.width - 20), box.y + 77 + Math.sin((i / 90) * (30 + k * 13) + k) * (30 + k * 7));
      if (i === 0) await page.mouse.down();
    }
    await page.mouse.up();
  }
  // How large the drawing would have been without shrinking it
  const full = await pad.evaluate((c: HTMLCanvasElement) => {
    const big = document.createElement('canvas');
    [big.width, big.height] = [c.clientWidth * 2, c.clientHeight * 2];
    big.getContext('2d')!.drawImage(c, 0, 0, big.width, big.height);
    return big.toDataURL().length * 0.75;
  });
  expect(full).toBeGreaterThan(100_000);
  await page.getByRole('checkbox').check();
  const sent = page.waitForRequest((r) => r.url().includes('/api/sign/'));
  await page.getByRole('button', { name: 'Sign complaint' }).click();
  const drawing = (await sent).postDataJSON().signature as string;
  // Width and height, from the start of the PNG
  const start = Buffer.from(drawing.split(',')[1]!, 'base64');
  expect(start.readUInt32BE(16)).toBeLessThanOrEqual(900);
  expect(start.readUInt32BE(20)).toBeLessThanOrEqual(360);
  const size = drawing.length * 0.75;
  expect(size).toBeGreaterThan(30_000);
  expect(size).toBeLessThanOrEqual(100_100);
  expect((await (await sent).response())!.status()).toBe(201);
});
