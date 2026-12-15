import { modelPixels } from "./model-pixels.mjs";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { forms } from "../js/data/forms.js";
import { bridgePresets } from "../js/data/bridge.js";
import { modelProfiles } from "../js/data/model-profiles.js";
import { organizationModels } from "../js/data/organization-models.js";
import { setLanguageCode, t } from "../js/i18n/i18n.js";

const { chromium } = createRequire(import.meta.url)("playwright");
const url = `http://127.0.0.1:${process.env.PORT || 8765}/`;
const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || "chrome" });
const errors = [];

async function openBridge(options = {}, mode = "normal") {
    const page = await browser.newPage({ locale: 'en-US', viewport: { width: 1440, height: 960 }, reducedMotion: 'reduce', ...options });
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

async function checkComparison(page) {
    await page.click('#bridge-save');
    await page.click('[data-bridge-preset="unbundled"]');
    await page.click('#bridge-compare');
    const panel = page.locator('#scenario-comparison');
    const models = panel.locator('figure');
    assert.equal(await models.count(), 2);
    const [a,b] = await models.evaluateAll(items => items.map(item => item.getBoundingClientRect().toJSON()));
    assert.ok(a.y === b.y && a.right <= b.left);
    for (const side of [0,1]) {
        const canvas = models.nth(side).locator('canvas');
        const pixels = await modelPixels(page, canvas);
        assert.ok(pixels.colored > 1000 && !pixels.clipped);
        assert.match(await canvas.getAttribute('aria-label'), side ? /B · Current scenario/ : /A · Saved scenario/);
    }
    const pictures = () => Promise.all([0,1].map(i => models.nth(i).locator('canvas').screenshot()));
    const original = await pictures();
    const box = await models.first().locator('canvas').boundingBox();
    await page.mouse.move(box.x + 80, box.y + 100);
    await page.mouse.down();
    await page.mouse.move(box.x + 146, box.y + 115, { steps: 3 });
    await page.mouse.up();
    const rotated = await pictures();
    assert.ok(rotated.every((pic,i) => !pic.equals(original[i])), 'Drag must rotate both views');
    await panel.locator('[data-pair-action="in"]').press('Enter');
    assert.ok((await pictures()).every((pic,i) => !pic.equals(rotated[i])), 'Zoom must affect both views');
    await panel.locator('[data-pair-action="reset"]').click();
    assert.ok((await pictures()).every((pic,i) => pic.equals(original[i])));
    const rows = panel.locator('tbody tr');
    const column = side => rows.locator(`td:nth-of-type(${side})`).allTextContents();
    assert.equal(await rows.count(), 7);
    const saved = await column(1);
    assert.ok(saved[0].includes(bridgePresets.multi_sided.label));
    assert.ok(saved[1].includes(forms.programmed.name));
    assert.deepEqual(saved.slice(2, 5), [forms.programmed.power, forms.programmed.coordination, modelProfiles.programmed.value]);
    assert.ok(saved[5] && saved[6]);
    assert.ok((await column(2))[1].includes(forms.divisional.name));
    const advice = panel.locator('.compare-advice');
    assert.equal(await advice.count(), 1);
    assert.match(await advice.textContent(), /Leadership · Managers → Division heads/);
    assert.ok((await advice.textContent()).includes(organizationModels.divisional.flow));
    assert.ok((await advice.textContent()).includes(modelProfiles.divisional.response));
    assert.ok((await advice.textContent()).includes(organizationModels.divisional.risks[1]));
    for (const locale of ['zh','ja','ko','es','fr','en']) {
        setLanguageCode(locale);
        await page.selectOption('#language-select', locale);
        assert.ok((await advice.textContent()).includes(t(modelProfiles.divisional.response)));
        assert.ok((await panel.locator('#compare-A canvas').getAttribute('aria-label')).includes(t('Saved scenario')));
        assert.equal(await panel.locator('[data-pair-action="in"]').getAttribute('aria-label'), t('Zoom in'));
    }
    await page.selectOption('[data-bridge-group="value"]', 'novelty');
    await page.click('[data-model-view="adjacent"]');
    assert.deepEqual(await column(1), saved);
    assert.ok((await column(2))[0].includes('Novelty'));
    await page.click('[data-bridge-preset="multi_sided"]');
    assert.equal(await advice.count(), 0);
    await page.selectOption('[data-bridge-group="boundary"]', 'owned');
    assert.match(await advice.textContent(), /Keep the reporting lines/);
    assert.match(await advice.textContent(), /Open ecosystem → Fully owned/);
    assert.match(await advice.textContent(), /one handoff/);
    assert.equal(await panel.locator('.compare-delta').textContent(), 'Same primary form');
    await page.click('#bridge-clear');
    await page.click('[data-bridge-preset="unbundled"]');
    await page.click('#bridge-save');
    await page.selectOption('[data-bridge-group="customer"]', 'niche');
    assert.match(await advice.textContent(), /Division heads → Specialists/);
    assert.match(await advice.textContent(), /No direct supervisor/);
    assert.ok((await advice.textContent()).includes(modelProfiles.professional.response));
    await page.click('#bridge-clear');
    assert.equal(await panel.textContent(), '');
    await page.click('#bridge-reset');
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
    assert.equal(await page.locator(".scenario-matrix thead th").count(), 2);
    await page.click("#bridge-undo");
    assert.equal(await page.inputValue("#scenario-preset-select"), "open");
    assert.equal(await page.locator(".scenario-matrix").count(), 0);
    await page.click("#bridge-clear");
    await page.click("#bridge-reset");
    assert.equal(await page.inputValue("#scenario-preset-select"), "multi_sided");
    for (const [group, choice] of Object.entries({ customer: "mass", value: "price_reliability", economics: "transaction", boundary: "owned" })) {
        await page.selectOption(`[data-bridge-group="${group}"]`, choice);
    }
    assert.equal(await page.textContent("#bridge-primary"), forms.programmed.name);
    assert.equal(await page.textContent("#bridge-adjacent"), forms.personal.name);
    await page.click('[data-model-view="adjacent"]');
    assert.equal(await page.locator("[data-role-index]").first().textContent(), "Chief");
    const personal = await modelPixels(page);
    assert.ok(personal.colored > 1000 && !personal.clipped, "Personal model missing or clipped");
    await page.click("#bridge-reset");
}

async function checkPerspectives(page) {
    const state = () => page.evaluate(() => ({
        choices: [...document.querySelectorAll('[data-bridge-group]')].map(el => el.value),
        scores: document.querySelector('#bridge-structure-diagram').innerHTML,
        preset: document.querySelector('#scenario-preset-select').value,
        form: document.querySelector('[data-model-view][aria-pressed="true"]').textContent
    }));
    const original = await state();
    const lens = key => page.locator(`[data-lens="${key}"]`);
    const reading = page.locator('#bridge-diagram-reading');
    const fallback = await page.locator('#bridge-diagram svg').count();
    const picture = () => page.locator(fallback ? '#bridge-diagram svg' : '.model-canvas').screenshot();
    const structure = await picture();
    await lens('power').press('Enter');
    assert.equal(await lens('power').getAttribute('aria-pressed'), 'true');
    assert.ok((await reading.textContent()).includes(forms.programmed.power));
    assert.deepEqual(await state(), original);
    const power = await picture();
    assert.ok(!power.equals(structure));
    await page.selectOption('#model-unit', '2');
    assert.match(await reading.textContent(), /Decision makers.*Leadership.*Managers/);
    assert.equal(await page.locator('#model-roles .has-authority').count(), 2);
    await lens('collaboration').click();
    assert.equal(await page.locator('#model-roles .has-authority').count(), 0);
    assert.equal(await page.inputValue('#model-unit'), '2');
    assert.match(await reading.textContent(), /Managers 1/);
    assert.deepEqual(await state(), original);
    await page.selectOption('#model-unit', '');
    assert.ok((await reading.textContent()).includes(organizationModels.programmed.flow));
    const collaboration = await picture();
    assert.ok(!collaboration.equals(structure) && !collaboration.equals(power));
    await lens('structure').click();
    assert.deepEqual(await state(), original);
    assert.ok(structure.equals(await picture()));
}

async function checkNodes(page) {
    const canvas = page.locator('.model-canvas');
    const picker = page.locator('#model-unit');
    const caption = page.locator('#bridge-diagram-reading');
    const role = page.locator('[data-role-index="1"]');
    await canvas.hover(); // Center manager in the programmed model.
    assert.match(await caption.textContent(), /Managers 2/);
    assert.equal(await picker.inputValue(), '');
    await canvas.click();
    await page.mouse.move(0, 0);
    assert.equal(await picker.inputValue(), '2');
    assert.equal(await role.getAttribute('aria-pressed'), 'true');
    assert.match(await caption.textContent(), /Reports to.*Leadership/);
    assert.match(await caption.textContent(), /Works with.*Operating teams/);
    await picker.press('End');
    assert.equal(await picker.inputValue(), '12');
    assert.match(await caption.textContent(), /Managers 3/);
    await picker.press('Home');
    assert.equal(await caption.textContent(), 'The boxes are roles or units; the branches show a chain of authority.');
    await page.click('[data-model-view="adjacent"]');
    await picker.selectOption('0');
    for (const locale of ['zh', 'ja', 'ko', 'es', 'fr', 'en']) {
        setLanguageCode(locale);
        await page.selectOption('#language-select', locale);
        assert.equal(await picker.inputValue(), '0');
        assert.ok((await caption.textContent()).includes(t(organizationModels.divisional.risks[0])));
        assert.ok((await caption.textContent()).includes(t('Headquarters')));
    }
    await page.click('[data-model-view="primary"]');
    assert.equal(await picker.inputValue(), '');
}

async function checkRoles(page) {
    const role = page.locator('[data-role-index="0"]');
    const caption = page.locator("#bridge-diagram-reading");
    const original = await caption.textContent();
    const fullModel = await modelPixels(page);
    await role.press("Enter");
    assert.equal(await role.getAttribute("aria-pressed"), "true");
    assert.ok((await modelPixels(page)).colored < fullModel.colored, "Inactive roles were not dimmed");
    assert.ok((await caption.textContent()).includes(organizationModels.programmed.descriptions[0]));
    await role.press("Space");
    assert.equal(await caption.textContent(), original);
    assert.deepEqual(await modelPixels(page), fullModel);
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
        const separator = locale === 'zh' ? '：' : ': ';
        assert.equal(await page.locator("#bridge-diagram canvas").getAttribute("aria-label"), `${t("Interactive organization model")}${separator}${t(forms.divisional.name)}`);
    }
    await page.click('[data-model-view="primary"]');
    assert.equal(await role.getAttribute("aria-pressed"), "false");
    assert.equal(await caption.textContent(), original);
}

async function checkChineseCopy(page) {
    await page.selectOption('#language-select', 'zh');
    const label = page.locator('[data-model-view="primary"] span');
    await page.click('[data-bridge-preset="unbundled"]');
    assert.equal(await label.textContent(), '案例推荐');
    assert.equal(await page.textContent('#bridge-primary'), '事业部制');
    assert.match(await page.textContent('#bridge-structure-diagram > p'), /专业自主型得分最高/);
    await page.click('[data-bridge-preset="long_tail"]');
    assert.equal(await page.locator('#bridge-structure-diagram li').filter({hasText: '（并列）'}).count(), 2);
    await page.selectOption('[data-bridge-group="customer"]', 'mass');
    assert.equal(await label.textContent(), '按选择推算');
    await page.selectOption('#language-select', 'en');
    assert.equal(await label.textContent(), 'Primary form');
    await page.click('#bridge-reset');
}

// Sample the composited image: a WebGL drawing buffer can be cleared after paint.
async function checkMobile() {
    const page = await openBridge({ viewport: {width: 390, height: 844}, isMobile: true, hasTouch: true });
    await page.selectOption("#scenario-preset-select", "unbundled");
    await page.tap('#bridge-save');
    await page.selectOption('#scenario-preset-select', 'open');
    await page.tap('#bridge-compare');
    for (const [side, name] of [['A', forms.divisional.name], ['B', forms.project.name]]) {
        await page.tap(`[data-compare-side="${side}"]`);
        const figure = page.locator('#scenario-comparison figure:visible');
        assert.equal(await figure.count(), 1);
        assert.ok((await figure.textContent()).includes(name));
        const pixels = await modelPixels(page, figure.locator('canvas'));
        assert.ok(pixels.colored > 1000 && !pixels.clipped);
    }
    await page.tap('#bridge-undo');
    assert.equal(await page.locator('#scenario-comparison canvas').count(), 0);
    await page.tap('#bridge-clear');
    await page.tap('[data-model-view="adjacent"]');
    assert.equal(await page.textContent("#bridge-adjacent"), forms.professional.name);
    await page.tap("#bridge-reset");
    const canvas = page.locator(".model-canvas");
    await canvas.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
    const box = await canvas.boundingBox();
    const tools = await page.locator("#model-tools").boundingBox();
    assert.ok(tools.y >= box.y + box.height || tools.y + tools.height <= box.y, "Tools cover the model");
    assert.ok(await page.locator("#model-tools button").evaluateAll(items => items.every(b => b.offsetWidth >= 44 && b.offsetHeight >= 44)));
    const original = await modelPixels(page);
    assert.ok(original.colored > 1000 && !original.clipped);
    await canvas.tap();
    assert.equal(await page.inputValue('#model-unit'), '2');
    await canvas.tap();
    assert.equal(await page.inputValue('#model-unit'), '');
    const client = await page.context().newCDPSession(page);
    const touch = (type, ...points) => client.send("Input.dispatchTouchEvent", {
        type, touchPoints: points.map(([x,y], id) => ({id, x: box.x + box.width / 2 + x, y: box.y + box.height / 2 + y}))
    });
    const scroll = await page.evaluate(() => scrollY);
    await touch("touchStart", [-50, 0]);
    await touch("touchMove", [0, 0]);
    await touch("touchMove", [50, 0]);
    await touch("touchEnd");
    assert.equal(await page.inputValue('#model-unit'), '');
    assert.notEqual((await modelPixels(page)).colored, original.colored, "Horizontal drag did not rotate");
    await page.tap("#model-reset");
    await touch("touchStart", [-50, 0], [50, 0]);
    await touch("touchMove", [-60, 0], [60, 0]);
    await touch("touchMove", [-70, 0], [70, 0]);
    await touch("touchEnd");
    assert.ok((await modelPixels(page)).colored > original.colored * 1.25, "Pinch did not zoom");
    assert.equal(await page.evaluate(() => scrollY), scroll);
    await page.tap("#model-reset");
    await touch("touchStart", [0, 60]);
    for (const y of [40, 20, 0, -20, -40]) await touch("touchMove", [0, y]);
    await touch("touchEnd");
    await page.waitForFunction(y => scrollY > y + 20, scroll);
    assert.deepEqual(await modelPixels(page), original, "Vertical scroll changed the model");
    await page.setViewportSize({ width: 320, height: 800 });
    for (const preset of ["multi_sided", "unbundled", "open", "free"]) {
        await page.selectOption("#scenario-preset-select", preset);
        for (const view of ["primary", "adjacent"]) {
            await page.tap(`[data-model-view="${view}"]`);
            const pixels = await modelPixels(page);
            assert.ok(pixels.colored > 500 && !pixels.clipped, `320px model missing or clipped: ${preset}/${view}`);
        }
    }
    await page.close();
}

async function checkEvolution() {
    const page = await openBridge({ reducedMotion: 'no-preference' });
    const diagram = page.locator('#bridge-diagram');
    const idle = () => page.waitForFunction(() => !document.querySelector('#bridge-diagram').hasAttribute('aria-busy'));
    const before = await modelPixels(page);
    const frames = await page.evaluate(() => window.framesDrawn);
    await page.click('[data-bridge-preset="unbundled"]');
    await page.click('[data-model-view="adjacent"]');
    assert.equal(await diagram.getAttribute('aria-busy'), 'true');
    await idle();
    assert.ok(await page.evaluate(n => window.framesDrawn > n + 3, frames));
    assert.equal(await page.locator('#model-unit option').count(), 11);
    const smaller = await modelPixels(page);
    assert.notDeepEqual(smaller, before);
    await page.evaluate(() => {
        for (const preset of ['open', 'free', 'unbundled', 'multi_sided']) {
            document.querySelector(`[data-bridge-preset="${preset}"]`).click();
        }
    });
    await idle();
    assert.deepEqual(await modelPixels(page), before, 'Last choice did not settle to the original model');
    assert.equal(await page.locator('#model-unit option').count(), 14);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.click('[data-bridge-preset="unbundled"]');
    await page.click('[data-model-view="adjacent"]');
    assert.equal(await diagram.getAttribute('aria-busy'), null);
    assert.deepEqual(await modelPixels(page), smaller);
    await page.close();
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
    if (mode === 'forced') await checkPerspectives(page);
    assert.ok(await page.locator("#model-tools").isHidden(), mode);
    if (mode === "loss") assert.equal(await role.getAttribute("aria-pressed"), "true");
    await page.click('[data-model-view="adjacent"]');
    assert.equal(await svg.getAttribute("aria-label"), forms.divisional.name);
    await role.press("Space");
    const caption = await page.textContent("#bridge-diagram-reading");
    assert.ok(caption.includes(organizationModels.divisional.descriptions[1]), mode);
    assert.match(caption, /2D fallback view/);
    await svg.locator('[data-unit="0"]').click();
    assert.equal(await page.inputValue('#model-unit'), '0');
    assert.match(await page.textContent('#bridge-diagram-reading'), /Headquarters.*Management risk/);
    await page.selectOption('#model-unit', '4');
    assert.match(await page.textContent('#bridge-diagram-reading'), /Division heads 1/);
    await page.click('#bridge-save');
    await page.click('[data-bridge-preset="open"]');
    const panel = page.locator('#scenario-comparison');
    if (mode === 'loss') {
        await panel.locator('canvas').first().evaluate(canvas => canvas.getContext('webgl2').getExtension('WEBGL_lose_context').loseContext());
    }
    await panel.locator('#compare-A svg').waitFor();
    assert.equal(await panel.locator('#compare-A line[data-changed]').count(), 2);
    assert.equal(await panel.locator('#compare-A rect[data-changed]').count(), 13);
    assert.match(await panel.locator('.compare-delta').textContent(), /Managers 1 ↔ Managers 2/);
    assert.ok((await panel.locator('.compare-advice').textContent()).includes(modelProfiles.project.response));
    assert.equal(await panel.locator('#compare-B line[data-changed]').count(), 15);
    assert.ok(await panel.locator('.compare-tools').isHidden());
    await page.close();
}

try {
    const desktop = await openBridge();
    await checkComparison(desktop);
    await checkEvolution();
    await checkPerspectives(desktop);
    const initial = await modelPixels(desktop);
    assert.ok(initial.colored > 1000 && !initial.clipped, "Desktop model missing or clipped");
    await checkNodes(desktop);
    await checkMobile();
    await checkScores(desktop);
    await checkRoles(desktop);
    await checkDrawing(desktop);
    await checkChineseCopy(desktop);
    for (const mode of ["forced", "unsupported", "loss", "missing"]) await checkFallback(mode);
    assert.deepEqual(errors, []);
    console.log(`Bridge browser checks passed (${browser.version()}): desktop, touch, scores, roles, nodes, evolution, perspectives, scenario comparison, synchronized views, advice, drawing and four fallback paths.`);
} finally {
    await browser.close();
}
