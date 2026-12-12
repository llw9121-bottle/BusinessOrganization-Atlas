import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { bridgePresets, bridgeGroups } from '../js/data/bridge.js';
import { canvasBlocks } from '../js/data/canvas-blocks.js';
import { forces, presets } from '../js/data/forces.js';
import { routes } from '../js/data/routes.js';
import { forms } from '../js/data/forms.js';
import { setLanguageCode, t } from '../js/i18n/i18n.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' });
const url = `http://127.0.0.1:${process.env.PORT || 8765}/`;
const errors = [];

async function open(view, width = 1440, fallback = false) {
    const page = await browser.newPage({ viewport: { width, height: 920 }, reducedMotion: 'reduce' });
    page.setDefaultTimeout(5000);
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(`${url}${fallback ? '?fallback=1' : ''}#${view}`);
    await page.locator('#bridge-primary').filter({ hasText: /\S/ }).waitFor({ state: 'attached' });
    return page;
}

async function checkCanvas() {
    const page = await open('bridge');
    const selection = () => page.locator('[data-bridge-group]').evaluateAll(items =>
        Object.fromEntries(items.map(item => [item.dataset.bridgeGroup, item.value])));
    const original = await selection();
    await page.click('#bridge-save');
    await page.click('#tab-canvas');
    const mappings = {
        segments: ['customer', 'segmented'], relationships: ['value', 'identity_community'],
        channels: ['boundary', 'mixed'], value: ['value', 'novelty'], resources: ['value', 'expertise'],
        activities: ['value', 'price_reliability'], partners: ['boundary', 'networked'],
        cost: ['value', 'price_reliability'], revenue: ['economics', 'recurring']
    };
    assert.equal(Object.keys(mappings).length, Object.keys(canvasBlocks).length);
    for (const [key, [group, option]] of Object.entries(mappings)) {
        await page.click(`[data-canvas-block="${key}"]`);
        assert.equal(await page.inputValue('#canvas-choice'), option);
        assert.equal(await page.textContent('#canvas-reason'), bridgeGroups[group].options[option].insight);
    }
    await page.selectOption('#canvas-choice', 'outcome_sharing');
    for (const locale of ['zh', 'ja', 'ko', 'es', 'fr', 'en']) {
        setLanguageCode(locale);
        await page.selectOption('#language-select', locale);
        assert.equal(await page.inputValue('#canvas-choice'), 'outcome_sharing');
        assert.equal(await page.textContent('#canvas-reason'), t(bridgeGroups.economics.options.outcome_sharing.insight));
    }
    assert.deepEqual(await selection(), original);
    await page.press('#canvas-apply', 'Enter');
    assert.deepEqual(await selection(), { ...original, economics: 'outcome_sharing' });
    assert.ok((await page.textContent('.scenario-matrix tbody td')).includes(bridgePresets.multi_sided.label));
    await page.click('#bridge-undo');
    assert.deepEqual(await selection(), original);
    await page.close();
}

async function checkForces() {
    const page = await open('bridge');
    const values = () => page.locator('[data-force-slider]').evaluateAll(sliders =>
        Object.fromEntries(sliders.map(item => [item.dataset.forceSlider, Number(item.value)])));
    for (const [key, side, profile] of [
        ['multi_sided', 'primary', 'scaling'], ['multi_sided', 'adjacent', 'diversify'],
        ['unbundled', 'adjacent', 'expertise'], ['open', 'primary', 'innovation'],
        ['open', 'adjacent', 'mission'], [null, 'adjacent', 'founding']
    ]) {
        if (key) await page.click(`[data-bridge-preset="${key}"]`);
        else {
            for (const [group, option] of Object.entries({customer: 'mass', value: 'price_reliability', economics: 'transaction', boundary: 'owned'})) {
                await page.selectOption(`[data-bridge-group="${group}"]`, option);
            }
        }
        await page.click(`[data-model-view="${side}"]`);
        await page.click('#bridge-open-forces');
        assert.equal(await page.textContent('#lab-title'), forms[key ? bridgePresets[key][side] : 'personal'].name);
        assert.deepEqual(await values(), presets[profile]);
        await page.press('#force-conflict', 'End');
        assert.equal(await page.textContent('#lab-title'), forms.political.name);
        assert.equal(await page.locator('[data-preset][aria-pressed="true"]').count(), 0);
        await page.click('#tab-bridge');
        assert.equal(await page.getAttribute(`[data-model-view="${side}"]`, 'aria-pressed'), 'true');
        await page.click('#tab-forces');
        assert.equal((await values()).conflict, 100);
        await page.click('#tab-bridge');
    }
    await page.close();
}

async function checkRoutes() {
    const page = await open('forces');
    const button = page.locator('#lab-route');
    for (const [key, force] of Object.entries(forces)) {
        await page.click(`[data-preset="${force.preset}"]`);
        assert.ok(await button.isVisible(), key);
        await button.press('Enter');
        assert.equal(await page.textContent('#route-title'), routes[force.route].title);
        assert.equal(await page.getAttribute(`[data-route="${force.route}"]`, 'aria-pressed'), 'true');
        const note = await page.textContent('#route-signal');
        assert.ok(note.includes(`${force.name} ${presets[force.preset][key]}`));
        assert.ok(note.includes(force.anchor) && note.includes(forms[force.form].risk));
        await page.click('#tab-forces');
    }
    await page.click('[data-preset="balanced"]');
    assert.ok(await button.isHidden());
    await page.click('#tab-transitions');
    assert.ok(await page.isHidden('#route-signal'));
    await page.click('#tab-forces');
    await page.press('#force-efficiency', 'End');
    await page.press('#force-proficiency', 'End');
    assert.ok(await button.isHidden());
    await page.close();
}

async function checkCases(fallback) {
    const page = await open('bridge', 1440, fallback);
    await page.click('[data-model-view="adjacent"]');
    for (const [key, preset] of Object.entries(bridgePresets)) {
        await page.selectOption('#model-unit', '1');
        await page.click('#tab-cases');
        const article = page.locator(`.case-entry:has([data-case-bridge="${key}"])`);
        assert.equal(await article.locator('.case-passage strong').count(), 1);
        assert.match(await article.locator('.case-bridge strong').innerText(), /interpretation/i);
        await article.locator('button').press('Enter');
        assert.equal(await page.inputValue('#scenario-preset-select'), key);
        assert.ok(await page.locator('[data-model-view="primary"]:focus[aria-pressed="true"]').count());
        const model = page.locator(fallback ? '#bridge-diagram svg' : '#bridge-diagram canvas');
        assert.ok((await model.getAttribute('aria-label')).includes(forms[preset.primary].name));
        assert.equal(await page.inputValue('#model-unit'), '');
        assert.ok(await page.isVisible('#case-disclaimer'));
    }
    await page.click('#bridge-reset');
    assert.ok(await page.isHidden('#case-disclaimer'));
    await page.close();
}

try {
    await checkCases(false);
    await checkCases(true);
    await checkRoutes();
    await checkForces();
    await checkCanvas();
    assert.deepEqual(errors, []);
    console.log(`Chapter checks passed (${browser.version()}).`);
} finally {
    await browser.close();
}
