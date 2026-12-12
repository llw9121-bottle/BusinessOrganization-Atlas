import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { forms } from "../js/data/forms.js";

const { chromium } = createRequire(import.meta.url)("playwright");
const url = `http://127.0.0.1:${process.env.PORT || 8765}/`;
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || "chrome" });
const errors = [];

async function openBridge(options = {}) {
    const page = await browser.newPage({ viewport: { width: 1440, height: 960 }, ...options });
    page.setDefaultTimeout(6000);
    page.on("pageerror", error => errors.push(error.message));
    await page.goto(`${url}#bridge`);
    await page.locator("#bridge-primary").filter({ hasText: /\S/ }).waitFor();
    return page;
}

async function checkScores(page) {
    const cases = [
        ["unbundled", "divisional", "professional", [["professional", 9], ["divisional", 6], ["project", 2]]],
        ["long_tail", "programmed", "project", [["programmed", 5], ["project", 4], ["community", 4]]],
        ["multi_sided", "programmed", "divisional", [["programmed", 7], ["divisional", 5], ["community", 5]]],
        ["free", "programmed", "community", [["programmed", 9], ["divisional", 4], ["community", 3]]],
        ["open", "project", "community", [["project", 12], ["professional", 4], ["community", 3]]]
    ];
    await page.click(".scenario-reasons summary");
    for (const [preset, primary, adjacent, top] of cases) {
        await page.click(`[data-bridge-preset="${preset}"]`);
        assert.equal(await page.textContent("#bridge-primary"), forms[primary].name);
        assert.equal(await page.textContent("#bridge-adjacent"), forms[adjacent].name);
        const scores = page.locator("#bridge-structure-diagram");
        assert.deepEqual(await scores.locator("li").allTextContents(), top.map(([key, value]) => `${forms[key].name}: ${value}`), preset);
        const widths = await scores.locator(".score-fill").evaluateAll(bars => bars.map(bar => +bar.getAttribute("width")));
        assert.deepEqual(widths, top.map(([, value]) => Math.round(130 * value / top[0][1])));
        assert.match(await page.textContent("#bridge-fit-state"), /Case interpretation/);
    }
    await page.click("#bridge-save");
    await page.selectOption('[data-bridge-group="customer"]', "mass");
    assert.equal(await page.inputValue("#scenario-preset-select"), "");
    assert.doesNotMatch(await page.textContent("#bridge-fit-state"), /Case interpretation/);
    assert.equal(await page.locator(".scenario-pair > div").count(), 2);
    await page.click("#bridge-undo");
    assert.equal(await page.inputValue("#scenario-preset-select"), "open");
    assert.equal(await page.locator(".scenario-pair").count(), 0);
    await page.click("#bridge-clear");
    await page.click("#bridge-reset");
    assert.equal(await page.inputValue("#scenario-preset-select"), "multi_sided");
}

try {
    const desktop = await openBridge();
    await checkScores(desktop);
    assert.deepEqual(errors, []);
    console.log("Bridge browser checks passed.");
} finally {
    await browser.close();
}
