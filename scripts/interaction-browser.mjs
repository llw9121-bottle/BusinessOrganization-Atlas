import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { forms } from '../js/data/forms.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' });
const url = `http://127.0.0.1:${process.env.PORT || 8765}/`;
const errors = [];
const page = await browser.newPage({ locale: 'en-US', viewport: { width: 1440, height: 920 }, reducedMotion: 'reduce' });
page.setDefaultTimeout(5000);
page.on('pageerror', error => errors.push(error.message));
const get = selector => page.locator(selector);
const click = selector => get(selector).click();
const select = (selector, value) => get(selector).selectOption(value);
const tab = name => click('#tab-' + name);
const block = name => click(`[data-canvas-block=${name}]`);
const choice = () => get('#canvas-choice').inputValue();

async function confirmation() {
    await click('#task-toggle');
    await click('#task-mode-auto');
    await click('#task-pin');
    await click('[data-model-view=adjacent]');
    await select('#task-matter', 'complaint');
    await click('#task-mode-auto');
    await select('#language-select', 'zh');
    assert.ok(await get('#task-confirm').isVisible());
    await click('#scenario-tools');
    assert.ok(await get('#share-delegation').isDisabled());
    assert.doesNotMatch(await get('#share-link').inputValue(), /task=/);
    await click('#tools-close');
    await click('#task-drill');
    assert.ok(await get('[data-choice=contain]').isDisabled());
    await click('#ai-return-task');
    await click('#task-confirm');
    await click('#task-undo');
    assert.ok(await get('#task-confirm').isVisible());
    await click('#task-redo');
    await select('#task-matter', 'service');
    assert.ok(await get('#task-confirm').isVisible());
    await click('[data-model-view=primary]');
    await click('#task-restore');
    assert.ok(await get('#task-confirm').isVisible());
    await click('[data-model-view=adjacent]');
    await select('#task-matter', 'complaint');
    assert.ok(await get('#task-confirm').isVisible());
    await select('#language-select', 'en');
    await click('#task-confirm');
    await click('#task-mode-confirm');
    await click('#task-pin');
    await click('#task-mode-auto');
    await click('#task-drill');
    await click('[data-choice=contain]');
    await click('[data-choice=recheck]');
    await get('#ai-drill input[value=backup]').check();
    await tab('bridge');
}

async function preserved() {
    assert.equal(await get('[data-model-view=adjacent]').getAttribute('aria-pressed'), 'true');
    assert.equal(await get('#task-matter').inputValue(), 'complaint');
    assert.equal(await get('#task-mode-auto').getAttribute('aria-pressed'), 'true');
    assert.ok(await get('#task-confirm').isHidden());
    assert.ok(await get('#task-comparison').isVisible());
    assert.ok(await get('#task-undo').isEnabled());
    assert.equal(await get('#ai-drill input:checked').count(), 1);
    assert.ok(await get('#ai-drill input[value=backup]').isChecked());
}

async function choices() {
    await click('[data-bridge-preset=multi_sided]');
    await preserved();
    await tab('canvas');
    await select('#canvas-choice', 'expertise');
    await click('#ai-canvas-mode [data-lens-choice=ai]');
    for (const link of ['connected-block', 'ai-related']) {
        await click(`[data-${link}=activities]`);
        await click(`[data-${link}=value]`);
        assert.equal(await choice(), 'expertise');
    }
    await block('revenue');
    await select('#canvas-choice', 'free_subsidy');
    await click('#canvas-apply');
    await preserved();
    await tab('canvas');
    await click('#canvas-calc > summary');
    await get('#calc-quantity').fill('6532');
    const name = await get('#calc-name').innerText();
    await block('partners');
    await select('#canvas-choice', 'owned');
    await block('revenue');
    assert.equal(await choice(), 'free_subsidy');
    assert.equal(await get('#calc-name').innerText(), name);
    assert.equal(await get('#calc-quantity').inputValue(), '6532');
    await click('#canvas-apply');
    assert.ok(await get('.bridge-calculation').isVisible());
    await preserved();
    await click('#bridge-undo');
    assert.ok(await get('.bridge-calculation').isHidden());
    await preserved();
    await click('[data-bridge-preset=open]');
    assert.ok(await get('#task-editor').isHidden());
    await click('#bridge-undo');
    await preserved();
}

async function previews() {
    await tab('forces');
    await get('#force-conflict').press('End');
    await tab('atlas');
    await click('[data-force=efficiency]');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'force-efficiency');
    assert.equal(await get('#force-conflict').inputValue(), '100');
    await tab('forms');
    await click('[data-form-index=political]');
    await get('#form-comparison').evaluate(el => el.open = true);
    await select('#compare-form-a', 'community');
    await select('#compare-form-b', 'personal');
    await tab('bridge');
    await get('[data-start-example]').first().click();
    assert.ok(await get('#lesson-bar').isVisible());
    assert.notEqual(await get('#force-conflict').inputValue(), '100');
    await block('revenue');
    await select('#canvas-choice', 'free_subsidy');
    await get('#calc-quantity').fill('999');
    await click('#lesson-close');
    await preserved();
    assert.equal(await get('#force-conflict').inputValue(), '100');
    assert.equal(await get('#compare-form-a').inputValue(), 'community');
    assert.equal(await get('#compare-form-b').inputValue(), 'personal');
    assert.equal(await get('#calc-quantity').inputValue(), '6532');
    await tab('forms');
    await click('#mirror-explore');
    assert.ok((await get('#lesson-title').innerText()).includes(forms.political.name));
    assert.ok((await get('#lesson-note').innerText()).includes(await get('#bridge-primary').innerText()));
    await click('#lesson-close');
    assert.equal(await page.evaluate(() => document.activeElement.id), 'mirror-explore');
    await tab('patterns');
    await click('#pattern-bridge-action');
    await click('#lesson-close');
    await tab('cases');
    await click('[data-case-bridge=free]');
    page.once('dialog', dialog => dialog.dismiss());
    await click('#lesson-apply');
    assert.ok(await get('#lesson-bar').isVisible());
    page.once('dialog', dialog => dialog.accept());
    await click('#lesson-apply');
    assert.equal(await get('#scenario-preset-select').inputValue(), 'free');
    assert.ok(await get('#lesson-bar').isHidden());
    await click('#bridge-undo');
    await preserved();
    await tab('transitions');
    for (const box of await get('#ai-drill input').all()) await box.check();
    await click('#ai-drill [data-choice=manual]');
    await click('[data-choice=contain]');
    await click('[data-choice=recheck]');
    assert.equal(await get('#ai-drill input:checked').count(), 0);
    assert.ok(await get('[data-choice=restart]').isDisabled());
    await tab('bridge');
    await click('#task-undo');
    assert.equal(await get('#task-mode-confirm').getAttribute('aria-pressed'), 'true');
}

async function target() {
    await tab('forces');
    await click('#ai-forces summary');
    await click('[data-preset=balanced]');
    assert.ok(await get('#ai-to-form').isHidden());
    await click('[data-preset=diversify]');
    assert.ok((await get('#ai-to-form').innerText()).includes(forms.divisional.name));
    await click('#ai-to-form');
    assert.equal(await get('#detail-title').innerText(), forms.divisional.name);
    assert.ok(await get('#ai-form-local').isVisible());
}

try {
    await page.goto(`${url}?fallback=1#bridge`);
    await confirmation();
    await choices();
    await previews();
    await target();
    assert.deepEqual(errors, []);
    console.log('Cross-chapter state, confirmation, previews, undo, recovery and force targets passed.');
} finally {
    if (errors.length) console.error(errors);
    await browser.close();
}
