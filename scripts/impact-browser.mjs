import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { organizationModels } from '../js/data/organization-models.js';
import { matters } from '../js/data/organization-impact.js';
import { modelPixels } from './model-pixels.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' });
const url = `http://127.0.0.1:${process.env.PORT || 8765}/`;
const errors = [];

async function exercise(width, fallback) {
    const page = await browser.newPage({ locale: 'en-US', viewport: { width, height: 940 }, reducedMotion: 'reduce' });
    page.on('pageerror', e => errors.push(e.message));
    page.setDefaultTimeout(5000);
    await page.goto(`${url}${fallback ? '?fallback=1' : ''}#bridge`);
    const get = selector => page.locator(selector);
    const issue = id => get(`[data-issue="${id}"]`).isVisible();
    const roles = get('#model-roles [data-role-index]');
    const primary = get('#bridge-primary');
    const graph = get('#bridge-diagram');
    await get(fallback ? '#bridge-diagram svg' : '#bridge-diagram canvas').waitFor();
    const score = await get('#bridge-structure-diagram').innerText();
    const cell = (key, index = 1) => get(`#task-comparison [data-comparison="${key}"] td`).nth(index).innerText();
    const comparison = get('#task-comparison');
    await get('#task-toggle').click();
    await get('#task-matter').selectOption('inquiry');
    await get('#task-mode-confirm').click();
    await get('#bridge-save').click();
    assert.ok(await comparison.isVisible());
    assert.equal(await cell('approvals', 0), '1');
    assert.match(await get('.task-insight').innerText(), /match/);
    await get('#task-mode-auto').click();
    await get('#task-absence').click();
    await get('#task-event').click();
    await get('#bridge-compare').click();
    assert.ok(await comparison.evaluate(el => el === document.activeElement));
    assert.match(await get('.task-insight').innerText(), /One less approval/);
    assert.match(await get('.task-shifts').innerText(), /Moved away/);
    assert.match(await get('.task-shifts').innerText(), /New duties/);
    assert.match(await get('.task-shifts').innerText(), /Retained/);
    assert.equal(await cell('approvals'), '0');
    assert.equal(await cell('pause', 0), 'Not required');
    assert.equal(await cell('pause'), 'Unassigned');
    assert.match(await cell('risks'), /Errors can spread/);
    assert.doesNotMatch(await cell('risks', 0), /Errors can spread/);
    assert.match(await cell('path'), /discount/);
    await get('#task-edit').click();
    await get('#task-restore').click();
    assert.equal(await cell('approvals'), '1');
    await get('#task-undo').press('Enter');
    assert.equal(await cell('pause'), 'Unassigned');
    await get('#task-redo').click();
    assert.equal(await get('[data-comparison="pause"]').count(), 0);
    assert.equal(await cell('approvals'), '1');
    assert.equal(await cell('risks'), await cell('risks', 0));
    await get('#task-editor summary').click();
    assert.equal(await cell('independent'), 'Different roles');
    await get('#task-review').selectOption('');
    assert.equal(await cell('independent'), 'Unassigned');
    await get('#task-undo').click();
    assert.equal(await cell('independent'), 'Different roles');
    await get('#task-owner').selectOption('Leadership');
    assert.equal(await cell('owner', 0), 'Managers');
    assert.equal(await cell('owner'), 'Leadership');
    await get('#task-pin').click();
    await get('.task-shifts button[data-locate="0"]').click();
    assert.equal(await roles.first().getAttribute('aria-pressed'), 'true');
    assert.match(await get('.task-delta').innerText(), /Own the outcome/);
    await get('#task-matter').selectOption('complaint');
    assert.match(await get('.task-insight').innerText(), /Separate examples only/);
    assert.equal(await get('.task-shifts').count(), 0);
    assert.ok(await get('#task-restore').isHidden());
    assert.ok(await get('#task-undo').isDisabled());
    await get('#task-mode-auto').click();
    await get('#task-matter').selectOption('inquiry');
    assert.equal(await cell('owner'), 'Leadership');
    await get('[data-model-view="adjacent"]').click();
    assert.match(await get('.task-insight').innerText(), /Separate examples only/);
    await get('[data-model-view="primary"]').click();
    await get('#task-confirm').click();
    for (const language of ['zh','ja','ko','fr','es','en']) {
        await get('#language-select').selectOption(language);
        assert.equal(await cell('approvals', 0), '1');
        assert.ok(await comparison.evaluate(el => el.scrollWidth <= el.clientWidth + 1), language);
    }
    assert.equal(await cell('owner'), 'Leadership');
    await get('#bridge-clear').click();
    assert.ok(await comparison.isHidden());
    await get('#task-toggle').click();
    await get('#bridge-save').click();
    await get('#task-toggle').click();
    await get('#task-pin').click();
    await get('#task-mode-draft').click();
    assert.ok(await get('#scenario-comparison').isHidden());
    assert.ok(await comparison.isVisible());
    await get('#task-toggle').click();
    assert.ok(await comparison.isHidden());
    assert.ok(await get('#scenario-comparison').isVisible());
    assert.equal(await get('#bridge-compare').getAttribute('aria-controls'), 'scenario-comparison');
    await get('[data-bridge-group="boundary"]').selectOption('owned');
    assert.ok(await get('#scenario-comparison .scenario-matrix').isVisible());
    await get('#task-toggle').click();
    await get('#task-pin').click();
    await get('#scenario-tools').click();
    assert.ok(await get('#comparison-option').isHidden());
    await get('#tools-close').click();
    await get('#task-unpin').click();
    await get('#scenario-tools').click();
    assert.ok(await get('#comparison-option').isVisible());
    await get('#tools-close').click();
    await get('#bridge-undo').click();
    assert.ok(await comparison.isHidden());
    await get('#bridge-clear').click();
    assert.equal(await get('#bridge-structure-diagram').innerText(), score);
    await get('#task-toggle').press('Enter');
    assert.equal(await get('#task-matter').inputValue(), 'service');
    for (const [id, template] of Object.entries(matters)) {
        if (id === 'service') continue;
        await get('#task-matter').selectOption(id);
        assert.equal(await get('#task-mode-manual').getAttribute('aria-pressed'), 'true');
        await get('#task-mode-auto').click();
        assert.ok((await get('.task-machine').innerText()).includes(template.action));
        await get('#task-event').press('Enter');
        const route = get('.task-route[aria-current=true]');
        assert.equal(await route.locator('.task-machine').count(), 0);
        assert.ok((await route.innerText()).includes(template.decision));
        assert.ok((await get('.task-handoff').innerText()).includes(template.event));
        if (width < 520) {
            await get('#task-visit').click();
            assert.ok(await route.evaluate(el => el.contains(document.activeElement)));
            await get('#task-return').click();
        }
        await get('#task-absence').click();
    }
    await get('#task-matter').selectOption('complaint');
    assert.ok(await issue('pause'));
    assert.match(await get('.task-handoff').innerText(), /Decide compensation/);
    await get('#task-event').click();
    assert.equal(await get('.task-route[aria-current=true] .task-machine').count(), 1);
    await get('#task-matter').selectOption('service');
    assert.equal(await issue('pause'), false);
    assert.equal(await get('#task-mode-manual').getAttribute('aria-pressed'), 'true');
    assert.equal(await get('.task-machine').count(), 0);
    await get('#task-mode-draft').click();
    assert.equal(await get('.task-machine').count(), 1);
    assert.match(await get('.task-route').first().innerText(), /Approve commitments/);
    assert.ok(await issue('unknown'));
    await get('#task-mode-confirm').click();
    assert.equal(await get('.task-route').first().locator('.task-machine').count(), 2);
    await get('#task-mode-auto').click();
    await get('#task-absence').click();
    assert.ok(await issue('pause'));
    await get('[data-issue="pause"] [data-fix="pause"]').press('Enter');
    assert.ok(await get('#task-pause').evaluate(e => e === document.activeElement));
    await get('#task-pause').selectOption('Operating teams');
    assert.equal(await issue('pause'), false);
    assert.ok(await issue('unknown'));
    await get('#task-quality').click();
    assert.ok(await issue('failed'));
    await get('#task-review').selectOption('Operating teams');
    assert.ok(await issue('independence'));
    await get('#task-reviewer').selectOption('same');
    assert.ok(await issue('self'));
    await get('#task-reviewer').selectOption('other');
    assert.equal(await issue('self'), false);
    assert.ok(await issue('failed'));
    await get('#task-exception').selectOption('');
    assert.ok(await issue('missing'));
    assert.match(await get('[data-issue="missing"]').innerText(), /Exceptions stall/);
    await get('#task-exception').selectOption('Managers');
    await get('#task-paths [data-locate="1"]').first().click();
    assert.equal(await roles.nth(1).getAttribute('aria-pressed'), 'true');
    assert.match(await get('.task-delta').innerText(), /Approve commitments/);
    for (const lens of ['power','collaboration','structure']) {
        await get(`#model-lenses [data-lens="${lens}"]`).click();
        assert.ok(await issue('failed'));
    }
    assert.equal(await get('#bridge-structure-diagram').innerText(), score);
    if (!fallback) {
        const pixels = await modelPixels(page);
        assert.ok(pixels.colored > 1000 && !pixels.clipped);
    }
    await get('[data-model-view="adjacent"]').click();
    assert.ok(await get('#task-confirm').isVisible());
    assert.equal(await get('#task-pause').inputValue(), 'Division heads');
    await get('#task-confirm').click();
    await get('[data-model-view="primary"]').click();
    assert.equal(await get('#task-pause').inputValue(), 'Operating teams');
    assert.ok(await issue('failed'));
    for (const language of ['zh','ja','ko','fr','es','en']) {
        await get('#language-select').selectOption(language);
        assert.equal(await get('#task-pause').inputValue(), 'Operating teams');
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth), false, language);
        assert.ok(await issue('failed'));
    }
    await get('#task-reset').click();
    assert.equal(await get('#task-mode-manual').getAttribute('aria-pressed'), 'true');
    await get('#task-toggle').click();
    assert.ok(await get('#task-paths').isHidden());
    assert.ok(await get('#bridge-risk').isVisible());
    assert.ok(await get('#bridge-plain').isVisible() || await get('.stage-conclusion').isVisible());
    assert.ok(await graph.isVisible());
    for (const [preset, side, form] of [['unbundled','primary','divisional'], ['unbundled','adjacent','professional'],
        ['open','primary','project'], ['open','adjacent','community'], ['multi_sided','primary','programmed'], [null,'adjacent','personal']]) {
        if (preset && await get('#scenario-preset-select').isVisible()) await get('#scenario-preset-select').selectOption(preset);
        else if (preset) await get(`[data-bridge-preset="${preset}"]`).click();
        else for (const [name,value] of Object.entries({customer:'mass',value:'price_reliability',economics:'transaction',boundary:'owned'})) {
            await get(`[data-bridge-group="${name}"]`).selectOption(value);
        }
        await get(`[data-model-view="${side}"]`).click();
        await get('#task-toggle').click();
        await get('#task-mode-auto').click();
        assert.deepEqual(await roles.allTextContents(), organizationModels[form].roles);
        await get('#task-editor summary').click();
        await get('#task-owner + button').click();
        assert.equal(await get('#model-roles [aria-pressed=true]').textContent(), await get('#task-owner').inputValue());
        assert.ok(await primary.isVisible());
        await get('#task-toggle').click();
    }
    await page.close();
}

try {
    for (const [width, fallback] of [[1440,false],[390,false],[320,true]]) await exercise(width, fallback);
    assert.deepEqual(errors, []);
    console.log('AI exercise: roles, risk recovery, six forms and languages, desktop/mobile, WebGL/SVG passed.');
} finally {
    await browser.close();
}
