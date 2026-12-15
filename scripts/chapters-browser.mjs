import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { bridgePresets, bridgeGroups } from '../js/data/bridge.js';
import { canvasBlocks } from '../js/data/canvas-blocks.js';
import { forces, presets } from '../js/data/forces.js';
import { routes } from '../js/data/routes.js';
import { organizationModels } from '../js/data/organization-models.js';
import { modelPixels } from './model-pixels.mjs';
import { forms } from '../js/data/forms.js';
import { setLanguageCode, t } from '../js/i18n/i18n.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' });
const url = `http://127.0.0.1:${process.env.PORT || 8765}/`;
const errors = [];

async function open(view, width = 1440, fallback = false) {
    const page = await browser.newPage({ locale: 'en-US', viewport: { width, height: 920 }, reducedMotion: 'reduce' });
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
        const before = await values();
        await page.click('#bridge-open-forces');
        assert.deepEqual(await values(), before);
        const target = Object.keys(forces).find(k => forces[k].preset === profile);
        assert.equal(await page.evaluate(() => document.activeElement.id), `force-${target}`);
        await page.press('#load-related-preset', 'Enter');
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
    assert.equal(await page.textContent('#lab-title'), 'No single leading force');
    assert.ok(await page.isHidden('#lab-diagram'));
    assert.ok(await button.isHidden());
    await page.click('#tab-transitions');
    assert.ok(await page.isHidden('#route-signal'));
    await page.click('#tab-forces');
    await page.press('#force-efficiency', 'End');
    await page.press('#force-proficiency', 'End');
    assert.equal(await page.textContent('#lab-title'), 'No single leading force');
    assert.ok((await page.textContent('#lab-summary')).includes(forces.proficiency.name));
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
        await article.locator('[data-case-bridge]').press('Enter');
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

async function checkForms(fallback) {
    const page = await open('forms', 1440, fallback);
    const detail = page.locator('#view-forms .scenario-figure');
    const picture = detail.locator(fallback ? '.model-viewport svg' : 'canvas');
    await picture.waitFor();
    const unit = detail.locator('select');
    const tools = detail.locator('.model-tools');
    assert.equal(await tools.isVisible(), !fallback);
    for (const [key, model] of Object.entries(organizationModels)) {
        await page.click(`[data-form-index="${key}"]`);
        assert.equal(await unit.locator('option').count(), model.positions.length + 1);
        assert.ok((await picture.getAttribute('aria-label')).includes(forms[key].name));
        if (!fallback) {
            const pixels = await modelPixels(page, picture);
            assert.ok(pixels.colored > 1000 && !pixels.clipped, key);
        }
        await detail.locator('[data-lens="power"]').click();
        await unit.selectOption('0');
        assert.ok((await detail.locator('figcaption').textContent()).includes(model.risks[0]));
    }
    assert.equal(await page.inputValue('#model-unit'), '');
    assert.equal(await page.getAttribute('#model-lenses [data-lens="structure"]', 'aria-pressed'), 'true');
    await page.click('[data-form-index="political"]');
    assert.ok(await detail.isHidden());
    assert.ok(await page.isVisible('#detail-diagram svg'));
    assert.ok(await page.isVisible('#detail-boundary'));
    await page.click('[data-form-index="project"]');
    assert.ok(await page.isHidden('#detail-boundary'));
    for (const width of [1440, 390, 320]) {
        await page.setViewportSize({ width, height: 920 });
        for (const locale of ['zh', 'ja', 'ko', 'es', 'fr', 'en']) {
            setLanguageCode(locale);
            await page.selectOption('#language-select', locale);
            assert.ok((await picture.getAttribute('aria-label')).includes(t(forms.project.name)));
            assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width} ${locale}`);
        }
        if (!fallback) {
            const before = await modelPixels(page, picture);
            assert.ok(before.colored > 500 && !before.clipped);
            await tools.locator('[data-model-action="in"]').click();
            assert.ok((await modelPixels(page, picture)).colored > before.colored);
            await tools.locator('[data-model-action="reset"]').click();
        }
    }
    if (!fallback) {
        await picture.evaluate(canvas => canvas.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext());
        await detail.locator('.model-viewport svg').waitFor();
        assert.ok(await tools.isHidden());
        assert.equal(await page.locator('#bridge-diagram canvas').count(), 1);
    }
    await unit.selectOption('2');
    assert.match(await detail.locator('figcaption').textContent(), /Management risk/);
    await page.close();
}

async function checkInspectionHandoff() {
    const page = await open('bridge');
    assert.equal(await page.locator('#view-forms canvas').count(), 0);
    await page.click('[data-model-view="adjacent"]');
    await page.selectOption('#model-unit', '2');
    await page.selectOption('#language-select', 'zh');
    await page.click('#bridge-open-form');
    const figure = page.locator('#view-forms .scenario-figure');
    await figure.locator('canvas').waitFor();
    assert.equal(await page.textContent('#detail-title'), await page.textContent('#bridge-adjacent'));
    await figure.locator('[data-role-index="1"]').press('Enter');
    await page.selectOption('#language-select', 'fr');
    setLanguageCode('fr');
    assert.equal(await figure.locator('figcaption').textContent(), t(organizationModels.divisional.descriptions[1]));
    await page.click('#tab-bridge');
    assert.equal(await page.inputValue('#model-unit'), '2');
    assert.equal(await page.getAttribute('[data-model-view="adjacent"]', 'aria-pressed'), 'true');
    await page.close();
    setLanguageCode('en');
}

try {
    await checkInspectionHandoff();
    await checkForms(false);
    await checkForms(true);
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
