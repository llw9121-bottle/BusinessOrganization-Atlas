import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { humanAIFlow } from '../js/data/human-ai.js';
import { createDraft, matters } from '../js/data/organization-impact.js';
import { organizationModels, unitRole } from '../js/data/organization-models.js';
import { modelPixels } from './model-pixels.mjs';

for (const [form, model] of Object.entries(organizationModels)) {
    for (const matter of Object.keys(matters)) {
        for (const mode of ['manual', 'draft', 'confirm', 'auto']) {
            const task = createDraft(form, mode, matter);
            const before = JSON.stringify(task);
            for (const outage of [false, true]) {
                const { paths, interrupted } = humanAIFlow(form, task, outage);
                assert.equal(interrupted, mode !== 'manual' && outage);
                assert.equal(paths.length, mode === 'manual' ? 0 : outage ? (mode === 'auto' ? 4 : 3) : 5);
                for (const { unit, field } of paths) {
                    assert.ok(model.positions[unit]);
                    assert.equal(model.roles[unitRole(unit)], task.assignments[field]);
                }
            }
            assert.equal(JSON.stringify(task), before);
        }
    }
    const task = createDraft(form, 'auto');
    task.assignments.review = task.assignments.execute;
    assert.ok(humanAIFlow(form, task).conflict);
    task.reviewer = 'other';
    const reviewed = humanAIFlow(form, task);
    assert.ok(!reviewed.conflict);
    for (const port of [0, 2]) assert.equal(new Set(reviewed.paths.filter(p => p.port === port).map(p => p.unit)).size, 2);
    task.assignments.pause = '';
    const failed = humanAIFlow(form, task, true);
    assert.deepEqual(failed.gaps, ['pause']);
    assert.ok(!failed.paths.some(p => p.field === 'pause'));
}

const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' });
const errors = [];
const url = `http://127.0.0.1:${process.env.PORT || 8765}/`;

async function aligned(figure) {
    const offsets = await figure.locator('.ha-routes g').evaluateAll(groups => groups.map(g => {
        const marker = g.querySelector('circle').getBoundingClientRect();
        const node = g.closest('.model-viewport').querySelector(`[data-unit="${g.dataset.target}"]`).getBoundingClientRect();
        return Math.hypot(marker.x + marker.width/2 - node.x - node.width/2, marker.y + marker.height/2 - node.y - node.height/2);
    }));
    assert.ok(offsets.length && offsets.every(diff => diff < 1.5), JSON.stringify(offsets));
}

async function check(width, fallback) {
    const page = await browser.newPage({ locale: 'en-US', viewport: { width, height: 940 }, reducedMotion: 'reduce' });
    page.on('pageerror', error => errors.push(error.message));
    page.setDefaultTimeout(6500);
    await page.goto(`${url}${fallback ? '?fallback=1' : ''}#bridge`);
    const figure = page.locator('#view-bridge .scenario-figure');
    const get = selector => figure.locator(selector);
    const path = get('.ha-routes path');
    const outage = get('.ha-head input');
    const lens = get('[data-lens=human-ai]');
    await get(fallback ? 'svg' : 'canvas').waitFor();
    const count = await get('option').count();
    await lens.click();
    assert.equal(await path.count(), 5);
    assert.equal(await get('option').count(), count);
    if (fallback) await aligned(figure);
    else {
        // The overlaid connectors intentionally meet the top edge of the viewport.
        await get('.ha-routes').evaluate(svg => svg.setAttribute('visibility', 'hidden'));
        const pixels = await modelPixels(page, get('canvas'));
        await get('.ha-routes').evaluate(svg => svg.removeAttribute('visibility'));
        assert.ok(pixels.colored > 500 && !pixels.clipped, JSON.stringify(pixels));
        assert.ok(await get('.ha-routes circle').evaluateAll(ends => ends.every(end => {
            const { clientWidth, clientHeight } = end.ownerSVGElement;
            return end.cx.baseVal.value > 5 && end.cx.baseVal.value < clientWidth - 5 &&
                end.cy.baseVal.value > 5 && end.cy.baseVal.value < clientHeight - 5;
        })));
        const initial = await path.first().getAttribute('d');
        await get('[data-model-action=in]').click();
        await page.waitForFunction(d => document.querySelector('#bridge-diagram .ha-routes path').getAttribute('d') !== d, initial);
        await get('[data-model-action=reset]').click();
        await get('[data-model-action=rotate]').click();
        await page.waitForFunction(d => document.querySelector('#bridge-diagram .ha-routes path').getAttribute('d') !== d, initial);
        await get('[data-model-action=reset]').click();
    }
    const agent = get('[data-agent="0"]');
    await agent.press('Enter');
    assert.ok(await agent.evaluate(b => b.matches(':focus[aria-pressed=true]')));
    assert.equal(await get('.ha-routes g[opacity="1"]').count(), 2);
    await get('[data-role-index="0"]').click();
    assert.equal(await agent.getAttribute('aria-pressed'), 'false');
    await get('select').selectOption('1');
    assert.equal(await get('.ha-routes g[opacity="1"]').count(), 1);
    await outage.check();
    assert.match(await get('.ha-note').innerText(), /Both tasks stop/);
    await get('[data-lens=power]').click();
    assert.equal(await get('.ha-routes').count(), 0);
    await lens.click();
    assert.ok(!await outage.isChecked());
    await page.click('#task-toggle');
    assert.equal(await path.count(), 0);
    assert.ok(await outage.isHidden());
    await page.selectOption('#task-matter', 'inquiry');
    await page.click('#task-mode-confirm');
    await get('[data-agent="2"]').click();
    assert.match(await get('.ha-note').innerText(), /Decide the discount/);
    await page.click('#task-mode-auto');
    await page.click('#task-event');
    assert.match(await get('.ha-note').innerText(), /Take over/);
    assert.equal(await get('.ha-routes [data-field=rules]').count(), 0);
    await page.click('#task-event');
    await page.click('#task-absence');
    assert.match(await get('.ha-warning').innerText(), /Pause execution.*Unassigned/);
    const before = await page.innerText('#task-editor');
    await outage.check();
    assert.equal(await get('.ha-routes [data-field=pause]').count(), 0);
    assert.equal(await page.innerText('#task-editor'), before);
    await agent.click();
    for (const language of ['zh','ja','ko','es','fr','en']) {
        await page.selectOption('#language-select', language);
        assert.ok(await outage.isChecked());
        assert.equal(await agent.getAttribute('aria-pressed'), 'true');
        assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${language} ${width}`);
        assert.ok(await figure.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    }
    if (width === 1440) {
        await page.locator('[data-start-example]').first().click();
        await page.click('#lesson-close');
        assert.ok(await outage.isChecked());
        assert.equal(await agent.getAttribute('aria-pressed'), 'true');
    }
    await page.click('#scenario-tools');
    assert.match(await page.innerText('#export-title'), /Structure/);
    const [download] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), page.click('#export-png')]);
    assert.ok(download.suggestedFilename().endsWith('-structure.png'));
    await page.click('#tools-close');
    assert.ok(await outage.isChecked());
    await page.click('#task-undo');
    assert.equal(await get('.ha-routes [data-field=pause]').count(), 1);
    await page.click('#task-toggle');
    assert.match(await get('.ha-head').innerText(), /example/);
    if (await page.isVisible('#nav-toggle')) await page.click('#nav-toggle');
    await page.click('#tab-forms');
    const detail = page.locator('#view-forms .scenario-figure');
    await detail.locator('[data-lens=human-ai]').click();
    for (const key of Object.keys(organizationModels)) {
        await page.click(`[data-form-index=${key}]`);
        assert.equal(await detail.locator('.ha-routes path').count(), 5);
        if (fallback) await aligned(detail);
    }
    if (!fallback) {
        await detail.locator('canvas').evaluate(el => el.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext());
        await detail.locator('svg[data-no-translate]:not(.ha-routes)').waitFor();
        await aligned(detail);
    }
    await page.click('[data-form-index=political]');
    assert.ok(await detail.isHidden());
    await page.close();
}

try {
    for (const width of [1440, 390, 320]) await check(width, width === 320);
    assert.deepEqual(errors, []);
    console.log('Human + AI: role paths, interruption, selection, preview, export, six languages, WebGL and SVG passed.');
} finally {
    await browser.close();
}
