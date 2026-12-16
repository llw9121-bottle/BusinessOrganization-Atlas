import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { languageForCountry } from '../functions/_middleware.js';
import { languageMeta } from '../js/i18n/languages.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || 'chrome' });
const url = `http://127.0.0.1:${process.env.PORT || 8765}/?fallback=1`;
const key = 'organization-atlas-language';
const errors = [];
try {
    const open = async locale => {
        const page = await browser.newPage({ locale, reducedMotion: 'reduce' });
        page.on('pageerror', error => errors.push(error.message));
        page.on('request', req => {
            if (/^https?:/.test(req.url()) && new URL(req.url()).origin !== new URL(url).origin) errors.push(req.url());
        });
        await page.goto(`${url}#about`);
        return page;
    };
    const verify = async (page, lang) => {
        await page.waitForSelector('#bridge-primary:not(:empty)', { state: 'attached' });
        assert.equal(await page.inputValue('#language-select'), lang);
        assert.equal(await page.getAttribute('html', 'lang'), languageMeta[lang].htmlLang);
        assert.ok(await page.isVisible('#view-about'));
    };
    for (const [locale, lang] of [['zh-CN','zh'], ['zh-TW','zh'], ['zh-Hant-HK','zh'], ['ja-JP','ja'], ['ko-KR','ko'], ['es-MX','es'], ['fr-CA','fr'], ['en-US','en'], ['de-DE','en']]) {
        const page = await open(locale);
        await verify(page, lang);
        assert.equal(await page.evaluate(k => localStorage.getItem(k), key), null);
        await page.close();
    }
    const page = await open('zh-CN');
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('DOM.enable');
    await cdp.send('CSS.enable');
    async function checkFonts(section) {
        await page.locator(section).scrollIntoViewIfNeeded();
        await page.evaluate(() => document.fonts.ready);
        const { root } = await cdp.send('DOM.getDocument');
        for (const [tag, weight] of [['h3', '500'], ['p', '400']]) {
            const selector = `${section} ${tag}`;
            const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector });
            const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId });
            assert.ok(fonts.length && fonts.every(font => font.isCustomFont), `${selector}: ${JSON.stringify(fonts)}`);
            assert.equal(await page.locator(selector).first().evaluate(el => getComputedStyle(el).fontWeight), weight);
        }
    }
    await checkFonts('.about-delegation');
    await page.selectOption('#language-select', 'en');
    await page.locator('#tab-canvas').evaluate(tab => tab.click());
    await page.click('#ai-canvas-mode button:last-child');
    await checkFonts('#ai-canvas');
    await page.locator('#tab-about').evaluate(tab => tab.click());
    await cdp.detach();
    await page.reload();
    await verify(page, 'en');
    await page.evaluate(k => localStorage.removeItem(k), key);
    let regional;
    await page.route(url, async route => {
        const response = await route.fetch();
        const body = (await response.text()).replace('<html ', `<html data-default-language="${regional}" `);
        await route.fulfill({ response, body });
    });
    for (const [country, lang] of [['CN','zh'], ['jp','ja'], ['KR','ko'], ['MX','es'], ['FR','fr'], ['DE','en'], [undefined,'en']]) {
        regional = languageForCountry(country);
        assert.equal(regional, lang);
        await page.reload();
        await verify(page, lang);
        assert.equal(await page.evaluate(k => localStorage.getItem(k), key), null);
        const labels = await page.locator('.about-page-link').evaluateAll(links => links.map(link => {
            const tab = document.getElementById(`tab-${link.dataset.aboutTarget}`);
            return [link.querySelector('span').textContent, tab.textContent.trim().replace(/^([0-9]+)\s+/, '$1 · ')];
        }));
        assert.equal(labels.length, 9);
        for (const [label, tab] of labels) assert.equal(label, tab);
        const example = await page.innerText('.about-assumption');
        if (lang !== 'en') assert.doesNotMatch(example, /Test a business assumption|Hold everything|Who should|Try the numbers/);
        for (const width of [1440, 390, 320]) {
            await page.setViewportSize({ width, height: 900 });
            assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${lang} ${width}`);
        }
    }
    await page.selectOption('#language-select', 'zh');
    assert.match(await page.innerText('.about-assumption'), /经营假设.*0.5 元.*亏损 5 万元.*组织推演/s);
    const start = page.locator('#about-try-assumption');
    await start.press('Enter');
    assert.ok(await page.isVisible('#calc-subsidy'));
    assert.ok(await page.locator('#calc-subsidy:focus').count());
    assert.equal(await page.inputValue('#calc-subsidy'), '0.5');
    await page.fill('#calc-subsidy', '1');
    assert.match(await page.innerText('#calc-experiment-result'), /-50,000/);
    await page.click('#canvas-apply');
    assert.match(await page.innerText('#bridge-review'), /补贴超出/);
    await page.locator('#tab-about').evaluate(tab => tab.click());
    await start.click();
    assert.equal(await page.inputValue('#calc-subsidy'), '1');
    await page.locator('#tab-about').evaluate(tab => tab.click());
    for (const button of await page.locator('[data-about-target]').all()) {
        const target = await button.getAttribute('data-about-target');
        await button.click();
        assert.ok(await page.isVisible(`#view-${target}`));
        await page.locator('#tab-about').evaluate(tab => tab.click());
    }
    regional = 'zh';
    await page.selectOption('#language-select', 'fr');
    await page.reload();
    await verify(page, 'fr');
    await page.evaluate(k => localStorage.setItem(k, 'invalid'), key);
    await page.reload();
    await verify(page, 'zh');
    await page.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw Error('disabled'); } }));
    await page.reload();
    await verify(page, 'zh');
    await page.selectOption('#language-select', 'en');
    await verify(page, 'en');
    regional = 'invalid';
    await page.reload();
    await verify(page, 'zh');
    assert.deepEqual(errors, []);
    console.log('Static browser defaults, regional overrides, stored preferences, About links and six-language layouts passed.');
} finally {
    await browser.close();
}
