import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { organizationModels } from '../js/data/organization-models.js';
import { arrangements, contexts, policies, stresses, custody, compareStructure, caseContexts, canvasContexts } from '../js/data/ai-evolution.js';
import { evolutionCopy } from '../js/i18n/ai-evolution.js';
import { bridgePresets } from '../js/data/bridge.js';
import { canvasBlocks } from '../js/data/canvas-blocks.js';

assert.deepEqual(Object.keys(caseContexts).sort(), Object.keys(bridgePresets).sort());
assert.deepEqual(Object.keys(canvasContexts).sort(), Object.keys(canvasBlocks).sort());
for (const [key, row] of Object.entries(evolutionCopy)) {
    assert.equal(row.length, 6, key);
    assert.ok(row.every(label => label.trim()), key);
}
let count = 0;
for (const [form, {roles}] of Object.entries(organizationModels)) {
    for (const context of contexts) for (const arrangement of arrangements) for (const policy of policies) {
        const study = {form, context, arrangement, policy};
        const r = compareStructure(study);
        for (const role of [r.execute, r.owner, r.review, r.pause, r.veto, r.release]) assert.ok(roles.includes(role));
        assert.equal(r.release, arrangement === 'autonomy' ? r.rules : r.decision);
        assert.equal(r.pause, policy === 'retain' ? r.decision : policy === 'central' ? roles[0] : r.execute);
        assert.equal(r.disruption, null);
        const disrupted = compareStructure({...study, outage:true});
        assert.deepEqual(disrupted, {...r, disruption: arrangement + 'Outage'});
        for (const key of [r.change, r.process, r.question, r.risk, disrupted.disruption, policy+'Trade']) assert.ok(evolutionCopy[key], key);
        count++;
    }
}
console.log(`${count} structure comparisons passed with and without an outage.`);

const {chromium} = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({channel: process.env.BROWSER_CHANNEL || 'chrome'});
const errors = [];
async function test(width, svg) {
    const page = await browser.newPage({locale:'en-US', viewport:{width, height:930}, reducedMotion:'reduce'});
    page.on('pageerror', err => errors.push(err.message));
    page.setDefaultTimeout(5000);
    const url = `http://127.0.0.1:${process.env.PORT || 8765}/${svg ? '?fallback=1' : ''}`;
    const chapter = key => page.goto(`${url}#${key}`);
    const get = key => page.locator(key);
    const click = key => get(key).click();
    const option = key => click(`[data-option=${key}]`);
    const focus = async selector => assert.ok(await get(selector).evaluate(el => el === document.activeElement), selector);
    const fits = async () => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width}: ${page.url()}`);
    await chapter('transitions');
    const score = await get('#bridge-structure-diagram').textContent();
    await click('#ai-pilot summary');
    await get('#ai-pilot input').first().check();
    await get('#ai-evolution summary').press('Enter');
    assert.equal(await get('#evo-form option').count(), 6);
    await get('#evo-form').selectOption('divisional');
    await get('#evo-context').selectOption('exception');
    const pause = get('.evo-table tbody tr').nth(2).locator('td').last();
    const owner = get('.evo-table tbody tr').last().locator('td').last();
    for (const key of arrangements) {
        await option(key);
        assert.equal(await pause.innerText(), 'Division heads');
        assert.equal(await owner.innerText(), 'Division heads');
    }
    await option('central');
    assert.equal(await pause.innerText(), 'Headquarters');
    await option('local');
    assert.equal(await pause.innerText(), 'Local teams');
    await get('#evo-outage').press('Space');
    assert.ok((await get('#evo-disruption').innerText()).includes('Local teams'));
    assert.equal(await get('#ai-pilot input:checked').count(), 1);
    assert.ok(await get('#ai-recovery').isHidden());
    await chapter('forms');
    await click('#ai-form-mode [data-lens-choice=ai]');
    await click('[data-form-index=professional]');
    await click('#ai-capability summary');
    for (const stress of stresses) {
        await option(stress);
        assert.ok(!await get('#ai-guard').isChecked());
        await get('#ai-guard').press('Space');
        assert.equal(await get('.evo-test').innerText(), evolutionCopy[stress+'Test'][0]);
    }
    await click('[data-form-index=political]');
    assert.ok(await get('#ai-capability').isHidden());
    await click('[data-form-index=personal]');
    assert.ok(!await get('#ai-guard').isChecked());
    await click('[data-form-index=professional]');
    assert.ok(await get('#ai-guard').isChecked());
    await click('[data-evolution-from=forms]');
    assert.equal(await get('#evo-form').inputValue(), 'professional');
    await option('assist');
    await click('#evo-back');
    await focus('[data-evolution-from=forms]');
    await chapter('forces');
    const sliders = () => get('[data-force-slider]').evaluateAll(nodes => nodes.map(n => n.value));
    const before = await sliders();
    await click('#ai-forces summary');
    await get('#ai-shared-rule').check();
    await get('#ai-local').check();
    assert.equal(await get('#ai-rule-power p').innerText(), evolutionCopy.jointLocal[0]);
    assert.deepEqual(await sliders(), before);
    await chapter('canvas');
    await click('#ai-canvas-mode [data-lens-choice=ai]');
    await click('[data-canvas-block=resources]');
    for (const key of custody) {
        await option(key);
        assert.equal(await get('#ai-trace').innerText(), evolutionCopy[key+'Trace'][0]);
    }
    await click('[data-evolution-from=canvas]');
    assert.equal(await get('#evo-context').inputValue(), 'review');
    await click('#evo-back');
    await focus('[data-evolution-from=canvas]');
    await chapter('cases');
    for (const [key, context] of Object.entries(caseContexts)) {
        const origin = `.case-actions:has([data-case-bridge=${key}]) [data-evolution-from=cases]`;
        await get(origin).press('Enter');
        assert.equal(await get('#evo-context').inputValue(), context);
        assert.equal(await get('#evo-form').inputValue(), bridgePresets[key].primary);
        assert.ok(await get('#lesson-bar').isHidden());
        await click('#evo-back');
        await focus(origin);
    }
    await chapter('bridge');
    await get('[data-start-example]').first().click();
    await chapter('transitions');
    await option('central');
    await click('#lesson-close');
    assert.equal(await get('#bridge-structure-diagram').textContent(), score);
    assert.equal(await get('[data-option=local]').getAttribute('aria-pressed'), 'true');
    assert.equal(await get('#evo-context').inputValue(), 'exception');
    assert.equal(await get('#evo-form').inputValue(), 'divisional');
    for (const [index, lang] of ['zh','ja','ko','es','fr','en'].entries()) {
        await get('#language-select').selectOption(lang);
        for (const view of ['forms','forces','canvas','cases','transitions']) {
            await chapter(view);
            await fits();
        }
        assert.equal(await get('#ai-evolution summary').innerText(), evolutionCopy.evolution[(index+1)%6]);
        assert.ok(await get('#evo-outage').isChecked());
        assert.equal(await get('#ai-pilot input:checked').count(), 1);
    }
    await page.close();
    console.log(`${width}px ${svg ? 'SVG' : 'WebGL'}: evolution flows and six locales passed.`);
}
try {
    for (const [width, svg] of [[320,true],[390,false],[1440,false]]) await test(width, svg);
    assert.deepEqual(errors, []);
} finally {
    if (errors.length) console.error(errors);
    await browser.close();
}
