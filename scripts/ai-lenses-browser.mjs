import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { lensCopy } from '../js/i18n/ai-lenses.js';
import { canvasBlocks } from '../js/data/canvas-blocks.js';
import { forms } from '../js/data/forms.js';
import { modelPixels } from './model-pixels.mjs';

for (const [key, row] of Object.entries(lensCopy)) {
    assert.equal(row.length, 6, key);
    assert.ok(row.every(label => label.trim()), key);
}
const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' });
const url = `http://127.0.0.1:${process.env.PORT || 8765}/`;
const errors = [];
async function exercise(width, fallback) {
    const page = await browser.newPage({ viewport: {width, height: 920}, locale: 'en-US', reducedMotion: 'reduce' });
    page.setDefaultTimeout(6000);
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(`${url}${fallback ? '?fallback=1' : ''}#canvas`);
    const chapter = key => page.goto(`${url}${fallback ? '?fallback=1' : ''}#${key}`);
    const score = await page.textContent('#bridge-structure-diagram');
    const values = () => page.locator('[data-force-slider]').evaluateAll(nodes => nodes.map(el => el.value));
    const sliders = await values();
    const fits = async () => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width}: ${page.url()}`);
    await page.click('[data-canvas-block="revenue"]');
    await page.click('#canvas-calc summary');
    const input = page.locator('#canvas-calc input:visible').first();
    await input.fill('321');
    await page.press('#ai-canvas-mode [data-lens-choice=ai]', 'Enter');
    assert.equal(await input.inputValue(), '321');
    await page.click('#canvas-calc summary');
    for (const key of Object.keys(canvasBlocks)) {
        await page.click(`[data-canvas-block="${key}"]`);
        assert.ok((await page.innerText('#ai-canvas')).includes(lensCopy[key + 'Risk'][0]));
        assert.equal(await page.locator('[data-ai-related]').count(), 3);
    }
    await page.locator('[data-ai-related]').first().click();
    assert.equal(await page.getAttribute('[data-canvas-block=revenue]', 'aria-pressed'), 'false');
    await chapter('transitions');
    await page.click('#ai-pilot > summary');
    assert.ok(await page.isHidden('#ai-recovery'));
    assert.ok(await page.isDisabled('[data-choice=limited]'));
    for (const box of await page.locator('#ai-pilot input').all()) await box.check();
    await page.click('[data-choice=limited]');
    await chapter('forms');
    await page.click('#ai-form-mode [data-lens-choice=ai]');
    const figure = page.locator('#detail-bridge-diagram canvas');
    if (!fallback) {
        const pixels = await modelPixels(page, figure);
        assert.ok(pixels.colored > 200 && !pixels.clipped);
    }
    for (const key of Object.keys(forms)) {
        await page.click(`[data-form-index="${key}"]`);
        assert.ok((await page.innerText('#ai-form')).includes(lensCopy[key][0]));
        if (key === 'political') {
            assert.equal(await page.locator('[data-ai-role]').count(), 0);
            continue;
        }
        const role = page.locator('[data-ai-duty=decision]');
        await role.click();
        assert.match(await page.getAttribute('#detail-model-roles [aria-pressed=true]', 'data-ai-label'), /Decision holder/);
        assert.equal(await page.getAttribute('#detail-model-roles [aria-pressed=true]', 'data-role-index'), await role.getAttribute('data-ai-role'));
        const exception = page.locator('[data-ai-duty=exception]');
        const initial = await exception.innerText();
        await page.press('#ai-form-local','Space');
        assert.notEqual(await exception.innerText(), initial);
        assert.equal(await page.getAttribute('#detail-model-roles [data-ai-exception]', 'data-role-index'), await exception.getAttribute('data-ai-role'));
        await page.press('#ai-form-local','Space');
    }
    await page.click('#ai-explore');
    assert.ok(await page.isVisible('[data-force-control=conflict] .ai-direction[open] p'));
    assert.ok(await page.isVisible('.lab-layout + #ai-forces'));
    await page.click('#ai-forces > summary');
    assert.equal(await page.locator('.ai-direction:visible').count(), 0);
    await page.click('#ai-forces > summary');
    for (const key of ['individual','distributed','hybrid','central']) {
        await page.click(`#ai-profiles [data-lens-choice=${key}]`);
        assert.ok((await page.innerText('#ai-tradeoff')).includes(lensCopy[key + 'Effect'][0]));
        assert.equal(await page.locator('.ai-direction:visible').count(), 7);
    }
    const direction = () => page.getAttribute('[data-force-control=separation] .ai-direction', 'data-direction');
    assert.equal(await direction(), 'down');
    await page.check('#ai-local');
    assert.equal(await direction(), 'up');
    await page.click('[data-pressure=separation]');
    assert.ok(await page.isVisible('[data-force-control=separation] .ai-direction[open] p'));
    await chapter('forms');
    await page.click('[data-form-index=divisional]');
    assert.ok(await page.isChecked('#ai-form-local'));
    await page.click('#ai-explore');
    assert.deepEqual(await values(), sliders);
    await page.click('#ai-to-pilot');
    assert.ok(await page.isVisible('.route-section + #ai-pilot[open]'));
    assert.ok(await page.isVisible('.ai-ready'));
    assert.equal(await page.getAttribute('[data-choice=limited]', 'aria-pressed'), 'true');
    await chapter('forces');
    await page.uncheck('#ai-local');
    await page.click('#ai-to-pilot');
    assert.equal(await page.locator('#ai-pilot input:checked').count(), 3);
    await chapter('atlas');
    await page.click('#ai-mix summary');
    await page.selectOption('#ai-complement','project');
    assert.equal(await page.locator('#ai-mix svg').count(), 2);
    assert.equal(await page.locator('#ai-complement option[value=political]').count(), 0);
    await chapter('bridge');
    assert.equal(await page.textContent('#bridge-structure-diagram'), score);
    await page.click('#task-toggle');
    await page.click('#task-mode-auto');
    assert.ok(await page.locator('#ai-recovery').evaluate(el => el.hidden));
    await page.click('#task-outage');
    assert.equal(await page.getAttribute('#task-mode-manual','aria-pressed'), 'true');
    await page.click('#task-undo');
    assert.equal(await page.getAttribute('#task-mode-auto','aria-pressed'), 'true');
    await page.click('#task-absence');
    await page.press('#task-drill','Enter');
    assert.ok(await page.isHidden('#ai-pilot-content'));
    assert.ok(await page.isDisabled('[data-choice=contain]'));
    await page.click('#ai-return-task');
    assert.ok(await page.locator('#task-pause').evaluate(el => document.activeElement === el));
    await page.click('#task-undo');
    assert.ok(await page.locator('#ai-recovery').evaluate(el => el.hidden));
    await page.click('#task-drill');
    await page.click('[data-choice=contain]');
    await page.press('[data-choice=recheck]','Enter');
    assert.ok(await page.locator('#ai-drill input').first().evaluate(el => document.activeElement === el));
    assert.ok(await page.isDisabled('[data-choice=restart]'));
    assert.equal(await page.locator('#ai-drill input:checked').count(), 0);
    for (const box of await page.locator('#ai-drill input').all()) await box.check();
    assert.equal(await page.locator('#ai-drill .ai-ready').count(), 0);
    await page.click('[data-choice=restart]');
    assert.ok(await page.isVisible('#ai-drill .ai-ready'));
    await page.uncheck('#ai-drill input[value=backup]');
    assert.ok(await page.isDisabled('[data-choice=restart]'));
    await page.click('#ai-drill [data-choice=manual]');
    assert.equal(await page.getAttribute('#ai-drill [data-choice=manual]','aria-pressed'),'true');
    await page.click('#ai-pilot summary');
    assert.equal(await page.getAttribute('[data-choice=limited]', 'aria-pressed'), 'true');
    await page.click('#ai-recovery summary');
    await page.click('[data-choice=drill]');
    await page.click('[data-choice=contain]');
    assert.equal(await page.getAttribute('#task-mode-auto','aria-pressed'), 'true');
    for (const [index, language] of ['en','zh','ja','ko','es','fr'].entries()) {
        await page.selectOption('#language-select', language);
        for (const view of ['canvas','forms','forces','transitions','atlas']) {
            await chapter(view);
            await fits();
            if (view === 'canvas') assert.equal(await page.innerText('[data-canvas-block=value] small'), lensCopy.value[index]);
            if (view === 'transitions') assert.equal(await page.innerText('[data-choice=recheck]'), lensCopy.recheckAction[index]);
            if (view === 'forms') {
                await page.click('[data-form-index=professional]');
                assert.ok((await page.innerText('#ai-form')).includes(lensCopy.professionalRisk[index]));
                await fits();
            }
        }
    }
    await page.close();
    console.log(`${width}px ${fallback ? 'SVG' : 'WebGL'}: AI lenses passed`);
}
try {
    for (const [width, fallback] of [[320,true],[390,false],[1440,false]]) await exercise(width, fallback);
    assert.deepEqual(errors, []);
} finally { await browser.close(); }
