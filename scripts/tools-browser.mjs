import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
import { inflateRawSync } from 'node:zlib';
import { modelPixels } from './model-pixels.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' });
const url = `http://127.0.0.1:${process.env.PORT || 8765}/`;
const errors = [];
async function open(width = 1440) {
    const page = await browser.newPage({ locale: 'en-US', viewport: { width, height: 950 }, reducedMotion: 'reduce' });
    page.setDefaultTimeout(15000);
    page.on('pageerror', e => errors.push(e.message));
    page.on('request', r => { if (/^https?:/.test(r.url()) && !r.url().startsWith(url)) errors.push(r.url()); });
    return page;
}

async function png(page) {
    const [download] = await Promise.all([page.waitForEvent('download'), page.click('#export-png')]);
    const bytes = await readFile(await download.path());
    assert.equal(bytes.toString('ascii', 1, 4), 'PNG');
    const parts = await page.evaluate(async data => {
        const img = new Image();
        img.src = `data:image/png;base64,${data}`;
        await img.decode();
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);
        const count = (y, height, colored) => {
            const pixels = ctx.getImageData(0, y, img.width, height).data;
            let n = 0;
            for (let i = 0; i < pixels.length; i += 4) {
                if (colored ? Math.abs(pixels[i] - pixels[i+2]) > 65 : pixels[i+1] < 150) n++;
            }
            return n;
        };
        return [count(0, 110), count(120, img.height - 240, true), count(img.height - 110, 110, true)];
    }, bytes.toString('base64'));
    assert.ok(parts.every(n => n > 200), `Missing PNG heading, model or legend: ${parts}`);
    return bytes;
}

async function checkTools() {
    const page = await open();
    await page.goto(url + '?private=1#bridge');
    const canvas = page.locator('#bridge-diagram canvas');
    await canvas.waitFor();
    await page.context().setOffline(true);
    await page.click('#bridge-save');
    await page.click('[data-bridge-preset="open"]');
    await page.click('[data-model-view="adjacent"]');
    await page.click('#model-lenses [data-lens="power"]');
    await page.click('#model-roles button:nth-child(2)');
    await page.click('#model-in');
    const before = await canvas.screenshot();
    await page.click('#model-present');
    await page.waitForFunction(() => document.fullscreenElement?.classList.contains('presenting'));
    assert.ok(await page.isHidden('#model-picker'));
    await page.click('#model-details');
    assert.ok(await page.isVisible('#model-unit'));
    await page.click('#model-details');
    assert.ok(await page.isHidden('#model-forces'));
    assert.ok((await modelPixels(page)).colored > 200);
    await page.click('#model-present');
    await page.waitForFunction(() => !document.fullscreenElement && !document.querySelector('.scenario-stage.presenting'));
    assert.ok(before.equals(await canvas.screenshot()), 'Camera or highlight changed after fullscreen');
    assert.equal(await page.getAttribute('#model-roles button:nth-child(2)', 'aria-pressed'), 'true');
    await page.click('#scenario-tools');
    for (const id of ['estimate-option', 'archive-estimate', 'share-estimate']) assert.ok(await page.isHidden('#' + id));
    const first = await png(page);
    await page.click('#tools-close');
    await page.click('#model-reset');
    await page.click('#scenario-tools');
    assert.ok(!first.equals(await png(page)));
    await page.fill('#archive-name', '  ');
    await page.press('#archive-name', 'Enter');
    assert.equal(await page.getAttribute('#archive-name', 'aria-invalid'), 'true');
    assert.ok(await page.isVisible('#tools-status.is-error'));
    assert.equal(await page.locator('#archive-list li').count(), 0);
    await page.fill('#archive-name', '<private>');
    assert.equal(await page.getAttribute('#archive-name', 'aria-invalid'), null);
    await page.click('#archive-save');
    await page.evaluate(() => Promise.all([...document.querySelectorAll('#view-bridge img')].map(img => img.decode())));
    await page.context().setOffline(false);
    const link = await page.inputValue('#share-link');
    assert.ok(!link.includes('private'));
    await page.evaluate(() => { window.print = () => window.dispatchEvent(new Event('beforeprint')); });
    await page.click('#export-report');
    await page.emulateMedia({ media: 'print' });
    const report = page.locator('#scenario-report');
    assert.ok(await report.isVisible());
    const summary = await report.locator('h1 + .report-summary').textContent();
    for (const id of ['bridge-adjacent', 'bridge-plain', 'bridge-experiment']) {
        assert.ok(summary.includes(await page.textContent('#' + id)), id);
    }
    assert.equal(await report.locator('tbody tr').count(), 7);
    assert.equal(await page.locator('button:visible').count(), 0);
    for (const id of ['bridge-primary','bridge-adjacent','bridge-risk','bridge-experiment','bridge-fit-summary']) {
        assert.ok((await report.textContent()).includes(await page.textContent(`#${id}`)), id);
    }
    const pdf = await page.pdf({ format: 'A4' });
    assert.equal(pdf.toString('ascii', 0, 5), '%PDF-');
    assert.ok(pdf.length > 10000);
    await page.emulateMedia({ media: 'screen' });
    await page.click('[data-bridge-preset="long_tail"]');
    await page.click('#scenario-tools');
    await page.uncheck('#include-comparison');
    await page.click('#export-report');
    assert.equal(await report.locator('table').count(), 0);
    await page.click('#scenario-tools');
    await page.fill('#archive-name', 'Second');
    await page.click('#archive-save');
    await page.reload();
    await page.click('#scenario-tools');
    assert.equal(await page.locator('#archive-list li').count(), 2);
    await page.locator('#archive-list li').filter({hasText: '<private>'}).locator('button').first().click();
    const restored = async () => {
        assert.equal(await page.inputValue('#scenario-preset-select'), 'open');
        assert.equal(await page.getAttribute('[data-model-view="adjacent"]', 'aria-pressed'), 'true');
    };
    await restored();
    await page.click('#scenario-tools');
    page.once('dialog', d => d.accept());
    await page.locator('#archive-list li').first().locator('button').last().click();
    await page.reload();
    await page.click('#scenario-tools');
    assert.equal(await page.locator('#archive-list li').count(), 1);
    await page.click('#tools-close');
    await page.goto(link);
    await page.waitForFunction(() => document.querySelector('#scenario-preset-select').value === 'open');
    await restored();
    await page.reload();
    await restored();
    assert.ok(await page.isHidden('#scenario-comparison'));
    await page.goto(url + '#bridge?view=invalid');
    await page.reload();
    assert.equal(await page.inputValue('#scenario-preset-select'), 'multi_sided');
    await page.close();
}

async function workbookSheets(page) {
    const [download] = await Promise.all([page.waitForEvent('download'), page.click('#export-excel')]);
    const bytes = await readFile(await download.path());
    const sheets = [];
    // Read the local ZIP entries without adding an XLSX dependency to the browser tests.
    let pos = 0;
    while (bytes.readUInt32LE(pos) === 0x04034b50) {
        const nameEnd = pos + 30 + bytes.readUInt16LE(pos + 26);
        const name = bytes.toString('utf8', pos + 30, nameEnd);
        const start = nameEnd + bytes.readUInt16LE(pos + 28);
        pos = start + bytes.readUInt32LE(pos + 18);
        if (name.startsWith('xl/worksheets/')) sheets.push(inflateRawSync(bytes.subarray(start, pos)).toString());
    }
    assert.match(sheets[0], /Scenario report.*Organizational form.*Key risk/s);
    return sheets;
}

async function checkEstimates() {
    const page = await open();
    await page.goto(url + '?fallback=1#about');
    await page.evaluate(() => { window.print = () => window.dispatchEvent(new Event('beforeprint')); });
    const report = page.locator('#scenario-report');
    const print = async () => {
        await page.click('#export-report');
        await page.emulateMedia({ media: 'print' });
        assert.ok(await report.isVisible());
    };
    const finish = async () => {
        await page.emulateMedia({ media: 'screen' });
        await page.evaluate(() => window.dispatchEvent(new Event('afterprint')));
    };
    await page.click('#about-try-assumption');
    await page.fill('#calc-subsidy', '1');
    await page.click('#calc-more summary');
    await page.fill('#calc-days', '73');
    await page.check('#calc-prepaid');
    await page.click('#canvas-apply');
    const original = await page.innerText('#bridge-review');
    await page.click('#scenario-tools');
    assert.ok(await page.isChecked('#include-estimate'));
    assert.ok(!(await page.isChecked('#share-estimate')));
    await page.check('#share-estimate');
    const hash = new URL(await page.inputValue('#share-link')).hash;
    assert.match(hash, /&calc=/);
    await page.click('#archive-save');
    const single = await workbookSheets(page);
    assert.equal(single.length, 2);
    assert.match(single[1], /Platform revenue per order.*<f>ROUND\(B3\*B6\/100,6\)<\/f><v>5<\/v>.*unit contribution margin.*<f>ROUND\(B12-B4,6\)<\/f><v>2<\/v>/s);
    assert.match(single[1], /Extra subsidy per order.*<f>[^<]+<\/f><v>-50000<\/v>/s);
    await print();
    assert.equal(await report.locator('.report-estimate figure svg').count(), 2);
    assert.match(await report.innerText(), /Platform revenue per order: ¥5.*unit contribution margin: ¥2/s);
    assert.match(await report.innerText(), /Key risk.*Extra subsidy per order.*-50,000.*Suggested lead/s);
    await finish();
    await page.click('#bridge-save');
    await page.click('#tab-canvas');
    await page.fill('#calc-subsidy', '0.5');
    await page.click('#canvas-apply');
    await page.click('#scenario-tools');
    assert.doesNotMatch(await page.inputValue('#share-link'), /&calc=/);
    const comparison = await workbookSheets(page);
    assert.equal(comparison.length, 3);
    assert.equal(comparison[1], single[1]);
    assert.match(comparison[2], /Balance with extra subsidy.*<\/f><v>0<\/v>/s);
    await print();
    assert.equal(await report.locator('tbody tr:last-child .compare-numbers').count(), 2);
    assert.match(await report.innerText(), /Extra subsidy per order.*¥1.*Extra subsidy per order.*¥0.5/s);
    await finish();
    assert.equal(await page.locator('.compare-numbers details[open]').count(), 0);
    await page.click('#scenario-tools');
    await page.uncheck('#include-estimate');
    const plain = await workbookSheets(page);
    assert.equal(plain.length, 1);
    assert.doesNotMatch(plain[0], /subsidy per order|Suggested lead|50000|<f>/i);
    await print();
    assert.equal(await report.locator('tbody tr').count(), 7);
    assert.equal(await report.locator('.report-estimate, .compare-numbers, .compare-calculation').count(), 0);
    assert.doesNotMatch(await report.innerText(), /50,000|Extra subsidy per order/);
    await finish();
    await page.reload();
    await page.click('#scenario-tools');
    await page.locator('#archive-list button').first().click();
    assert.equal(await page.innerText('#bridge-review'), original);
    await page.click('#tab-canvas');
    assert.equal(await page.inputValue('#calc-subsidy'), '1');
    await page.uncheck('#calc-prepaid');
    assert.equal(await page.inputValue('#calc-days'), '73');
    await page.close();
    const recipient = await open();
    await recipient.goto(url + '?fallback=1' + hash);
    await recipient.waitForSelector('#bridge-review');
    assert.equal(await recipient.innerText('#bridge-review'), original);
    await recipient.click('#tab-canvas');
    assert.equal(await recipient.inputValue('#calc-subsidy'), '1');
    await recipient.uncheck('#calc-prepaid');
    assert.equal(await recipient.inputValue('#calc-days'), '0');
    await recipient.fill('#calc-subsidy', '2');
    await recipient.click('#tab-bridge');
    assert.equal(await recipient.innerText('#bridge-review'), original);
    await recipient.close();
}

async function checkDelegation() {
    const page = await open();
    await page.goto(url + '#bridge');
    await page.click('#task-toggle');
    await page.selectOption('#task-matter', 'complaint');
    await page.click('#task-pin');
    await page.click('#task-mode-auto');
    await page.click('#task-event');
    await page.click('#task-absence');
    await page.click('#task-quality');
    await page.click('#task-editor summary');
    await page.selectOption('#task-review', await page.inputValue('#task-execute'));
    const comparison = await page.innerText('#task-comparison');
    await page.press('#task-tools', 'Enter');
    assert.ok(await page.isHidden('#archive-estimate'));
    assert.ok(await page.isChecked('#archive-delegation'));
    await page.fill('#archive-name', 'private');
    await page.click('#archive-save');
    assert.match(await page.innerText('#archive-list'), /Complaints and disputes · A\/B/);
    assert.doesNotMatch(await page.inputValue('#share-link'), /task=|calc=/);
    await page.check('#share-delegation');
    const link = await page.inputValue('#share-link');
    assert.match(link, /task=/);
    assert.doesNotMatch(decodeURIComponent(link), /private|baseline|calc=|Manual/);
    const sheets = await workbookSheets(page);
    assert.equal(sheets.length, 2);
    const evidence = ['A · Manual', 'B · AI acts within rules', 'Compensation is requested', 'Errors can spread', 'Verification failed', 'Not confirmed', 'Moved away'];
    for (const text of evidence) assert.ok(sheets[1].includes(text), text);
    await page.evaluate(() => { window.print = () => window.dispatchEvent(new Event('beforeprint')); });
    await page.click('#export-report');
    const report = page.locator('#scenario-report .report-delegation');
    for (const text of evidence) assert.ok((await report.textContent()).includes(text), text);
    assert.ok((await page.pdf({ format: 'A4' })).length > 10000);
    await page.reload();
    await page.click('#scenario-tools');
    assert.ok(await page.isHidden('#include-delegation'));
    await page.locator('#archive-list button').first().click();
    assert.equal(await page.innerText('#task-comparison'), comparison);
    assert.ok(await page.isDisabled('#task-undo'));
    await page.click('#task-restore');
    assert.equal(await page.getAttribute('#task-mode-manual', 'aria-pressed'), 'true');
    await page.click('#task-undo');
    assert.equal(await page.innerText('#task-comparison'), comparison);
    await page.click('[data-model-view="adjacent"]');
    await page.click('#task-tools');
    assert.ok(await page.isDisabled('#share-delegation'));
    assert.ok(await page.isVisible('#share-pending'));
    await page.click('#archive-save');
    const pending = (await workbookSheets(page))[1];
    assert.match(pending, /Confirm roles for this form/);
    assert.match(pending, /Separate examples only/);
    await page.click('#export-report');
    assert.match(await report.textContent(), /Confirm roles for this form/);
    await page.reload();
    await page.click('#scenario-tools');
    await page.locator('#archive-list button').first().click();
    assert.equal(await page.getAttribute('[data-model-view="adjacent"]', 'aria-pressed'), 'true');
    await page.click('#task-confirm');
    await page.click('#task-tools');
    assert.ok(await page.isEnabled('#share-delegation'));
    await page.uncheck('#include-delegation');
    assert.equal((await workbookSheets(page)).length, 1);
    await page.click('#export-report');
    assert.equal(await report.count(), 0);
    await page.close();

    const recipient = await open(320);
    await recipient.goto(link);
    assert.ok(await recipient.isHidden('#task-comparison'));
    assert.equal(await recipient.inputValue('#task-matter'), 'complaint');
    assert.ok(await recipient.isVisible('#task-editor [data-issue="pause"]'));
    assert.ok(await recipient.isVisible('#task-editor [data-issue="failed"]'));
    assert.ok(await recipient.isVisible('#task-editor [data-issue="independence"]'));
    for (const language of ['zh','fr','es','ko','ja','en']) {
        await recipient.selectOption('#language-select', language);
        await recipient.click('#task-tools');
        assert.ok(!await recipient.isChecked('#share-delegation'));
        assert.ok(await recipient.locator('#tools-dialog').evaluate(el => el.scrollWidth <= el.clientWidth));
        await recipient.check('#share-delegation');
        assert.equal(await recipient.inputValue('#share-link'), link);
        await recipient.keyboard.press('Escape');
    }
    await recipient.click('#task-tools');
    const single = await workbookSheets(recipient);
    assert.match(single[1], /Verification failed/);
    assert.doesNotMatch(single[1], /A · Manual/);
    await recipient.close();
}

async function checkFallback() {
    const page = await open(320);
    await page.addInitScript(() => {
        Object.defineProperty(window, 'localStorage', { get() { throw new Error('blocked'); } });
        Object.defineProperty(navigator, 'clipboard', { value: undefined });
        Element.prototype.requestFullscreen = undefined;
    });
    let release;
    const held = new Promise(resolve => { release = resolve; });
    await page.route('**/three.module.min.js', async route => { await held; await route.abort(); });
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.selectOption('#scenario-preset-select', 'unbundled');
    await page.waitForSelector('#bridge-diagram svg');
    release();
    await page.click('#model-present');
    assert.equal(await page.getAttribute('#model-present', 'aria-pressed'), 'true');
    assert.ok(await page.locator('#bridge-workspace').evaluate(el => el.inert));
    await page.keyboard.press('Escape');
    assert.equal(await page.getAttribute('#model-present', 'aria-pressed'), 'false');
    await page.context().setOffline(true);
    for (const language of ['zh','fr','es','ko','ja','en']) {
        await page.selectOption('#language-select', language);
        assert.ok(await page.isVisible('.stage-conclusion'));
        assert.ok(await page.isHidden('#bridge-plain'));
        for (const view of ['adjacent','primary']) {
            await page.click('[data-model-view="' + view + '"]');
            assert.equal(await page.textContent('.stage-conclusion'), await page.textContent('#bridge-plain'));
        }
        assert.equal(await page.textContent('.preset-picker span'), await page.textContent('#scenario-preset-select option:checked'));
        await page.click('#scenario-tools');
        assert.ok(await page.isHidden('#comparison-option'));
        assert.ok(await page.isDisabled('#archive-save'));
        assert.ok(await page.locator('#tools-dialog').evaluate(el => el.scrollWidth <= el.clientWidth));
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
        await page.click('#share-copy');
        assert.ok(await page.isVisible('#tools-status.is-error'));
        assert.ok(await page.isVisible('#share-status'));
        assert.ok(await page.locator('#share-link').evaluate(el => el.selectionEnd === el.value.length));
        await png(page);
        await page.keyboard.press('Escape');
    }
    await page.selectOption('#scenario-preset-select', 'open');
    assert.equal(await page.inputValue('#scenario-preset-select'), 'open');
    await page.close();
}

try {
    await checkDelegation();
    await checkTools();
    await checkEstimates();
    await checkFallback();
    assert.deepEqual(errors, []);
    console.log(`Scenario tools passed in ${browser.version()}`);
} finally {
    await browser.close();
}
