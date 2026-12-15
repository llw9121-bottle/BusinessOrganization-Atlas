import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFile } from 'node:fs/promises';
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
    await page.waitForFunction(() => document.fullscreenElement);
    assert.ok(await page.isHidden('#model-picker'));
    await page.click('#model-details');
    assert.ok(await page.isVisible('#model-unit'));
    await page.click('#model-details');
    assert.ok(await page.isHidden('#model-forces'));
    assert.ok((await modelPixels(page)).colored > 200);
    await page.click('#model-present');
    await page.waitForFunction(() => !document.fullscreenElement);
    assert.ok(before.equals(await canvas.screenshot()), 'Camera or highlight changed after fullscreen');
    assert.equal(await page.getAttribute('#model-roles button:nth-child(2)', 'aria-pressed'), 'true');
    await page.click('#scenario-tools');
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
    await checkTools();
    await checkFallback();
    assert.deepEqual(errors, []);
    console.log(`Scenario tools passed in ${browser.version()}`);
} finally {
    await browser.close();
}
