import { canvasBlocks } from "../data/canvas-blocks.js";
import { bridgeGroups } from "../data/bridge.js";
import { groupLabels, editBridgeChoice } from "./bridge-view.js";
import { openChapter } from "./navigation.js";
import { canvasConnections, searchExample } from "../data/learning.js";
import { escapeHtml } from "../core/html.js";
import { applyStaticTranslations, t } from "../i18n/i18n.js";
import { calculationSnapshot, initCalculation, restoreDraft, showCalculation, suspendCalculation } from './canvas-calculation.js';
import { patternExamples } from '../data/canvas-math.js';
import { renderCanvasLens } from './ai-lenses.js';

let activeCanvasBlock = "value";
let exampleActive = false;
let revenueExample = null;
let calculationKey = 'transaction';
let choices = {};
const revenueChoices = { separate: 'recurring', catalog: 'transaction', platform: 'free_subsidy', licensing: 'outcome_sharing', ads: 'free_subsidy' };
const panel = document.getElementById('canvas-calc');
const choice = document.getElementById('canvas-choice');

function renderReason() {
    const [group] = canvasBlocks[activeCanvasBlock].suggestion;
    document.getElementById('canvas-reason').textContent = t(bridgeGroups[group].options[choice.value].insight);
    if (activeCanvasBlock === 'revenue') calculationKey = revenueExample;
    if (activeCanvasBlock === 'partners' && panel.open) calculationKey = choice.value;
    showCalculation(activeCanvasBlock, activeCanvasBlock === 'partners' ? choice.value : calculationKey);
}

function updateCanvasBlock(blockKey) {
    const block = canvasBlocks[blockKey];
    const [group, suggestion] = block.suggestion;
    if (blockKey === 'revenue') revenueExample ??= suggestion;
    const draft = blockKey === 'revenue' ? revenueChoices[revenueExample] || revenueExample : choices[blockKey] ?? suggestion;
    activeCanvasBlock = blockKey;
    renderCanvasLens(blockKey);
    document.getElementById('canvas-question-label').textContent = t(groupLabels[group]);
    choice.replaceChildren(...Object.entries(bridgeGroups[group].options).map(([key, option]) => new Option(t(option.label), key)));
    choice.value = draft;
    renderReason();
    const zoneKeys = {
        "Customer": "customer",
        "Offer": "offer",
        "Infrastructure": "infrastructure",
        "Financial viability": "financial"
    };
    document.getElementById("canvas-title").textContent = t(block.title);
    document.getElementById("canvas-definition").textContent = t(block.definition);
    document.getElementById("canvas-question").textContent = t(block.question);
    document.getElementById("canvas-org-lens").textContent = t(block.orgLens);
    document.getElementById("canvas-warning").textContent = t(block.warning);
    document.querySelectorAll("[data-canvas-block]").forEach((button) => {
        button.setAttribute("aria-pressed", String(button.dataset.canvasBlock === blockKey));
        button.classList.toggle("is-connected", canvasConnections[blockKey].related.includes(button.dataset.canvasBlock));
    });
    const connection = canvasConnections[blockKey];
    document.getElementById("canvas-connection-copy").textContent = t(connection.explanation);
    document.getElementById("canvas-connection-links").innerHTML = connection.related.map((key) =>
        `<button class="studio-button quiet" type="button" data-connected-block="${key}">${escapeHtml(t(canvasBlocks[key].title))} <span aria-hidden="true">↗</span></button>`
    ).join("");
    document.getElementById("canvas-example").hidden = !exampleActive;
    document.getElementById("canvas-example-copy").textContent = t(searchExample[blockKey]);
    document.querySelectorAll("[data-canvas-zone]").forEach((zone) => {
        zone.classList.toggle("is-active", zone.dataset.canvasZone === zoneKeys[block.zone]);
    });
    applyStaticTranslations(document.getElementById("view-canvas"));
}

export function renderCanvasView() {
    updateCanvasBlock(activeCanvasBlock);
}

export function suspendCanvas(guided) {
    const saved = { activeCanvasBlock, choices, revenueExample, calculationKey };
    const sections = [panel, document.getElementById('calc-experiment'), document.getElementById('calc-more')].map(el => [el, el.open]);
    const restore = suspendCalculation();
    choices = guided ? {} : { ...choices };
    exampleActive = guided;
    if (guided) {
        revenueExample = calculationKey = 'ads';
        updateCanvasBlock('value');
    } else renderCanvasView();
    return () => {
        exampleActive = false;
        ({ activeCanvasBlock, choices, revenueExample, calculationKey } = saved);
        restore();
        for (const [el, expanded] of sections) el.open = expanded;
        renderCanvasView();
    };
}

export function openCanvasCalculation(pattern, focusTarget = '#canvas-calc summary') {
    revenueExample = patternExamples[pattern] || 'transaction';
    panel.open = true;
    updateCanvasBlock('revenue');
    document.getElementById('calc-experiment').open = Boolean(patternExamples[pattern]);
    openChapter('canvas', document.querySelector(focusTarget));
}

export function initCanvasView() {
    initCalculation();
    document.addEventListener('atlas:restore-calculation', ({ detail }) => {
        panel.open = Boolean(detail);
        if (!detail) return;
        restoreDraft(detail);
        const partner = Object.hasOwn(bridgeGroups.boundary.options, detail.key);
        if (partner) choices.partners = detail.key;
        else revenueExample = detail.key;
        updateCanvasBlock(partner ? 'partners' : 'revenue');
        const experiment = document.getElementById('calc-experiment');
        experiment.open = !experiment.hidden;
        const { days, payment, delivery, prepaid } = detail.values;
        document.getElementById('calc-more').open = Boolean(days || payment || delivery || prepaid);
    });
    panel.addEventListener('toggle', () => {
        if (!panel.open) return;
        if (activeCanvasBlock === 'partners') calculationKey = choice.value;
        else revenueExample ??= 'transaction';
    });
    choice.addEventListener('change', () => {
        if (activeCanvasBlock === 'revenue') revenueExample = choice.value;
        else choices[activeCanvasBlock] = choice.value;
        renderReason();
    });
    document.getElementById('canvas-apply').addEventListener('click', () => {
        const invalid = panel.open && panel.querySelector('input:invalid');
        if (invalid) {
            if (invalid.closest('details') !== panel) invalid.closest('details').open = true;
            invalid.reportValidity();
            return;
        }
        const [group] = canvasBlocks[activeCanvasBlock].suggestion;
        editBridgeChoice(group, choice.value, calculationSnapshot() ?? undefined);
        openChapter('bridge', document.querySelector(`[data-bridge-group="${group}"]`));
    });
    document.getElementById("canvas-connection-links").addEventListener("click", (event) => {
        const button = event.target.closest("[data-connected-block]");
        if (button) {
            updateCanvasBlock(button.dataset.connectedBlock);
            document.querySelector(`[data-canvas-block="${activeCanvasBlock}"]`).focus();
        }
    });
    document.querySelectorAll("[data-canvas-block]").forEach((button) => {
        button.addEventListener("click", () => updateCanvasBlock(button.dataset.canvasBlock));
    });
}
