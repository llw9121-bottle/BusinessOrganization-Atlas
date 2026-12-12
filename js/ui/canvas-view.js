import { canvasBlocks } from "../data/canvas-blocks.js";
import { bridgeGroups } from "../data/bridge.js";
import { groupLabels, editBridgeChoice } from "./bridge-view.js";
import { openChapter } from "./navigation.js";
import { canvasConnections, searchExample } from "../data/learning.js";
import { escapeHtml } from "../core/html.js";
import { applyStaticTranslations, t } from "../i18n/i18n.js";

let activeCanvasBlock = "value";
let exampleActive = false;
const choice = document.getElementById('canvas-choice');

function renderReason() {
    const [group] = canvasBlocks[activeCanvasBlock].suggestion;
    document.getElementById('canvas-reason').textContent = t(bridgeGroups[group].options[choice.value].insight);
}

function updateCanvasBlock(blockKey) {
    const block = canvasBlocks[blockKey];
    const [group, suggestion] = block.suggestion;
    const draft = blockKey === activeCanvasBlock && choice.value || suggestion;
    activeCanvasBlock = blockKey;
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

export function setCanvasExample(active) {
    exampleActive = active;
    updateCanvasBlock(activeCanvasBlock);
}

export function initCanvasView() {
    choice.addEventListener('change', renderReason);
    document.getElementById('canvas-apply').addEventListener('click', () => {
        const [group] = canvasBlocks[activeCanvasBlock].suggestion;
        editBridgeChoice(group, choice.value);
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
