import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { bridgePresets, bridgeGroups } from '../js/data/bridge.js';
import { canvasBlocks } from '../js/data/canvas-blocks.js';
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

try {
    await checkCanvas();
    assert.deepEqual(errors, []);
    console.log(`Chapter checks passed (${browser.version()}).`);
} finally {
    await browser.close();
}
