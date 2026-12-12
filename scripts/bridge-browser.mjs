import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { forms } from "../js/data/forms.js";
import { organizationModels } from "../js/data/organization-models.js";
import { setLanguageCode, t } from "../js/i18n/i18n.js";

const { chromium } = createRequire(import.meta.url)("playwright");
const url = `http://127.0.0.1:${process.env.PORT || 8765}/`;
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || "chrome" });
const errors = [];

async function openBridge(options = {}, mode = "normal") {
    const page = await browser.newPage({ viewport: { width: 1440, height: 960 }, ...options });
    page.setDefaultTimeout(6000);
    page.on("pageerror", error => errors.push(error.message));
    if (mode === "missing") await page.route("**/three.module.min.js", route => route.abort());
    await page.addInitScript(mode => {
        if (mode === "unsupported") {
            const getContext = HTMLCanvasElement.prototype.getContext;
            HTMLCanvasElement.prototype.getContext = function(type, ...args) {
                return type.startsWith("webgl") ? null : getContext.call(this, type, ...args);
            };
        }
        window.framesDrawn = 0;
        const clear = WebGL2RenderingContext.prototype.clear;
        WebGL2RenderingContext.prototype.clear = function(...args) {
            if (this.canvas.matches(".model-canvas")) window.framesDrawn++;
            return clear.apply(this, args);
        };
    }, mode);
    await page.goto(`${url}${mode === "forced" ? "?fallback=1" : ""}#bridge`);
    await page.locator("#bridge-primary").filter({ hasText: /\S/ }).waitFor();
    if (mode === "normal" || mode === "loss") await page.waitForFunction(() => window.framesDrawn > 0);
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

async function checkRoles(page) {
    const role = page.locator('[data-role-index="0"]');
    const caption = page.locator("#bridge-diagram-reading");
    const original = await caption.textContent();
    await role.press("Enter");
    assert.equal(await role.getAttribute("aria-pressed"), "true");
    assert.ok((await caption.textContent()).includes(organizationModels.programmed.descriptions[0]));
    await role.press("Space");
    assert.equal(await caption.textContent(), original);
    await page.click('[data-model-view="adjacent"]');
    await role.press("Enter");
    for (const locale of ["zh", "ja", "ko", "es", "fr", "en"]) {
        setLanguageCode(locale);
        await page.selectOption("#language-select", locale);
        const model = organizationModels.divisional;
        assert.equal(await role.textContent(), t(model.roles[0]));
        assert.equal(await role.getAttribute("aria-pressed"), "true");
        assert.ok((await caption.textContent()).includes(t(model.descriptions[0])));
        assert.equal(await page.locator("#model-roles").getAttribute("aria-label"), t("Team roles"));
        assert.equal(await page.locator("#model-tools").getAttribute("aria-label"), t("View controls"));
        for (const [id, label] of Object.entries({rotate: "Rotate model", in: "Zoom in", out: "Zoom out", reset: "Reset view"})) {
            const button = page.locator(`#model-${id}`);
            assert.equal(await button.getAttribute("aria-label"), t(label));
            assert.equal(await button.getAttribute("title"), t(label));
        }
        assert.equal(await page.locator("#bridge-diagram canvas").getAttribute("aria-label"), `${t("Interactive organization model")}: ${t(forms.divisional.name)}`);
    }
    await page.click('[data-model-view="primary"]');
    assert.equal(await role.getAttribute("aria-pressed"), "false");
    assert.equal(await caption.textContent(), original);
}

async function checkDrawing(page) {
    const frames = () => page.evaluate(() => window.framesDrawn);
    const expectStill = async () => {
        // Let the preceding interaction paint before sampling idle frames.
        await page.evaluate(() => new Promise(requestAnimationFrame));
        const count = await frames();
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        assert.equal(await frames(), count, "Unexpected WebGL draw while inactive");
    };
    await expectStill();
    const first = await frames();
    await page.click("#model-rotate");
    await page.waitForFunction(n => window.framesDrawn > n + 2, first);
    await page.click("#tab-canvas");
    await expectStill();
    const paused = await frames();
    await page.click("#tab-bridge");
    await page.waitForFunction(n => window.framesDrawn > n + 1, paused);
    await page.evaluate(() => {
        Object.defineProperty(document, "hidden", { configurable: true, value: true });
        document.dispatchEvent(new Event("visibilitychange"));
    });
    await expectStill();
    const hidden = await frames();
    await page.evaluate(() => {
        delete document.hidden;
        document.dispatchEvent(new Event("visibilitychange"));
    });
    await page.waitForFunction(n => window.framesDrawn > n + 1, hidden);
    await page.click("#model-reset");
    await page.setViewportSize({ width: 1180, height: 900 });
    await page.waitForFunction(() => {
        const canvas = document.querySelector(".model-canvas");
        return canvas.width === canvas.clientWidth;
    });
    await expectStill();
}

async function checkFallback(mode) {
    const page = await openBridge({}, mode);
    const role = page.locator('[data-role-index="1"]');
    if (mode === "loss") {
        await role.click();
        await page.locator(".model-canvas").evaluate(canvas => canvas.getContext("webgl2").getExtension("WEBGL_lose_context").loseContext());
    }
    const svg = page.locator("#bridge-diagram svg");
    await svg.waitFor();
    assert.ok(await page.locator("#model-tools").isHidden(), mode);
    if (mode === "loss") assert.equal(await role.getAttribute("aria-pressed"), "true");
    await page.click('[data-model-view="adjacent"]');
    assert.equal(await svg.getAttribute("aria-label"), forms.divisional.name);
    await role.press("Space");
    const caption = await page.textContent("#bridge-diagram-reading");
    assert.ok(caption.includes(organizationModels.divisional.descriptions[1]), mode);
    assert.match(caption, /2D fallback view/);
    await page.close();
}

try {
    const desktop = await openBridge();
    await checkScores(desktop);
    await checkRoles(desktop);
    await checkDrawing(desktop);
    for (const mode of ["forced", "unsupported", "loss", "missing"]) await checkFallback(mode);
    assert.deepEqual(errors, []);
    console.log("Bridge browser checks passed.");
} finally {
    await browser.close();
}
