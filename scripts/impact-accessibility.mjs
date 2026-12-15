import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' });
const url = `http://127.0.0.1:${process.env.PORT || 8765}/`;
const errors = [];

async function exercise(width, fallback) {
    const page = await browser.newPage({ viewport: { width, height: width === 1440 ? 900 : 640 }, reducedMotion: 'reduce' });
    page.setDefaultTimeout(6000);
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(`${url}${fallback ? '?fallback=1' : ''}#bridge`);
    await page.waitForSelector(`#bridge-diagram ${fallback ? 'svg' : 'canvas'}`);
    const key = k => page.keyboard.press(k);
    const focused = async selector => {
        const state = await page.evaluate(selector => {
            const el = document.activeElement;
            const rect = (el.querySelector('#task-insight') ?? el).getBoundingClientRect();
            const top = document.querySelector('.masthead').getBoundingClientRect().bottom;
            return { id: el.id, match: el.matches(selector), visible: el.getBoundingClientRect().top >= top && rect.bottom <= innerHeight + 1,
                top, y: rect.y, bottom: rect.bottom };
        }, selector);
        assert.ok(state.match && state.visible, `${width} ${selector}: ${JSON.stringify(state)}`);
    };
    async function tabTo(selector, backward = false) {
        for (let i = 0; i < 32; i++) {
            await key(backward ? 'Shift+Tab' : 'Tab');
            if (await page.evaluate(s => document.activeElement.matches(s), selector)) return focused(selector);
        }
        assert.fail(`Cannot tab to ${selector}`);
    }
    for (const language of ['zh','en','ja','ko','es','fr']) {
        await page.selectOption('#language-select', language);
        const score = await page.textContent('#bridge-structure-diagram');
        await page.focus('#task-toggle');
        await key('Enter');
        await focused('#task-toggle');
        await key('Tab');
        await key('ArrowDown');
        await focused('#task-matter');
        assert.equal(await page.inputValue('#task-matter'), 'inquiry');
        await key('Tab');
        await key('Enter');
        await focused('#task-pin');
        await tabTo('#task-mode-auto');
        await key('Space');
        await focused('#task-mode-auto');
        await key('Tab');
        await key('Enter');
        await focused('#task-event');
        assert.ok(await page.isVisible('#task-route-exception[aria-current=true]'));
        if (width < 520) {
            await tabTo('#task-visit');
            await key('Enter');
            await focused('.task-route:first-child[aria-current=true] button');
            await tabTo('#task-return');
            await key('Enter');
            await focused('#task-mode-auto');
        }
        await tabTo('#task-absence');
        await key('Enter');
        await focused('.task-risk [data-fix="pause"]');
        const reason = await page.textContent('[data-issue="pause"] span');
        const status = () => page.textContent('#bridge-announcement');
        assert.ok((await status()).includes(reason));
        await key('Enter');
        await focused('#task-pause');
        assert.equal(await page.getAttribute('#task-pause', 'aria-describedby'), await page.getAttribute('[data-issue="pause"] span', 'id'));
        await key('ArrowDown');
        await focused('#task-pause');
        assert.ok(!(await status()).includes(reason));
        assert.ok(await page.isVisible('[data-issue="unknown"]'));
        await tabTo('#task-undo', true);
        await key('Enter');
        assert.ok((await status()).includes(reason));
        await tabTo('#task-pin', true);
        await key('Enter');
        await focused('#task-comparison');
        assert.ok((await status()).includes(await page.textContent('#task-insight')));
        assert.deepEqual(await page.locator('[data-comparison="approvals"] td').allTextContents(), ['1','0']);
        await key('Tab');
        await key('Enter');
        await focused('#task-mode-auto');
        await tabTo('#task-tools', true);
        await key('Enter');
        assert.ok(await page.isHidden('#archive-estimate'));
        assert.ok(await page.isChecked('#archive-delegation'));
        await tabTo('#archive-save');
        await key('Enter');
        await key('Escape');
        await focused('#task-tools');
        await page.press('[data-model-view="adjacent"]', 'Enter');
        assert.equal(await page.getAttribute('#bridge-diagram','aria-busy'), null);
        await page.press('[data-model-view="primary"]', 'Enter');
        await page.press('#task-undo', 'Enter');
        await page.press('#task-restore', 'Enter');
        assert.ok((await status()).includes(await page.textContent('#task-confirm')));
        await page.press('#task-tools', 'Enter');
        assert.ok(await page.isDisabled('#share-delegation'));
        await page.locator('#archive-list button').first().press('Enter');
        await focused('#task-matter');
        assert.ok((await status()).includes(reason));
        assert.equal(await page.textContent('#bridge-structure-diagram'), score);
        const problems = await page.evaluate(() => {
            const issues = [];
            if (document.documentElement.scrollWidth > innerWidth) issues.push('viewport overflow');
            if (getComputedStyle(document.documentElement).scrollBehavior !== 'auto') issues.push('motion');
            const ids = [...document.querySelectorAll('[id]')].map(el => el.id);
            for (const el of document.querySelectorAll('#task-editor *, #task-paths *, #task-comparison *')) {
                if (el.id && ids.indexOf(el.id) !== ids.lastIndexOf(el.id)) issues.push(`duplicate ${el.id}`);
                for (const attr of ['aria-controls', 'aria-labelledby', 'aria-describedby', 'for']) {
                    for (const id of (el.getAttribute(attr) || '').split(' ')) if (id && !ids.includes(id)) issues.push(id);
                }
            }
            return issues;
        });
        assert.deepEqual(problems, [], `${width} ${language}: ${problems}`);
        await page.press('#task-toggle', 'Enter');
    }
    await page.close();
    console.log(`${width}px ${fallback ? 'SVG' : 'WebGL'}: six languages passed`);
}

try {
    for (const width of [320, 390, 1440]) {
        for (const fallback of [true, false]) await exercise(width, fallback);
    }
    assert.deepEqual(errors, []);
} finally {
    await browser.close();
}
