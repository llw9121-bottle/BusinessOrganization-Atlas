import { stages } from "../data/stages.js";
import { routes } from "../data/routes.js";
import { forces } from "../data/forces.js";
import { forms } from "../data/forms.js";
import { openChapter } from "./navigation.js";
import { renderTransitionLenses } from './ai-lenses.js';
import { applyStaticTranslations, labelSeparator, t } from "../i18n/i18n.js";
import { escapeHtml } from "../core/html.js";

let activeStage = "birth";
let activeRoute = "personal-machine";
let activeSignal = null;

export function suspendTransitions() {
    const stage = activeStage, route = activeRoute, signal = activeSignal;
    return () => {
        activeSignal = signal;
        updateStage(stage);
        updateRoute(route);
    };
}

export function describeSignal({ key, high, balance, gap }) {
    const force = forces[key];
    return `${t(force.name)} ${high} − ${t(force.anchor)} ${balance} = ${gap}`;
}

export function clearTransition() {
    activeSignal = null;
    document.getElementById('route-signal').hidden = true;
}

export function showTransition(signal) {
    activeSignal = signal;
    updateRoute(forces[signal.key].route);
    openChapter('transitions', document.getElementById('route-title'));
}

function updateStage(stageKey) {
    activeStage = stageKey;
    const stage = stages[stageKey];
    const stageNames = {
        birth: "Birth",
        youth: "Youth",
        maturity: "Maturity",
        midlife: "Midlife",
        renewal: "Renewal",
        demise: "Ending"
    };
    const stageNumber = String(Object.keys(stages).indexOf(stageKey) + 1).padStart(2, "0");
    document.getElementById("stage-number").textContent = `${t("Stage")} ${stageNumber} / ${t(stageNames[stageKey])}`;
    document.getElementById("stage-title").textContent = t(stage.title);
    document.getElementById("stage-summary").textContent = t(stage.summary);
    document.getElementById("stage-reading").textContent = t(stage.reading);
    document.getElementById("stage-warning").textContent = t(stage.warning);
    document.getElementById("stage-forms").innerHTML = stage.tags
        .map((tag) => `<span>${escapeHtml(t(tag))}</span>`)
        .join("");
    document.querySelectorAll("[data-stage]").forEach((button) => {
        button.setAttribute("aria-pressed", String(button.dataset.stage === stageKey));
    });
    applyStaticTranslations(document.getElementById("view-transitions"));
}

function updateRoute(routeKey) {
    activeRoute = routeKey;
    const route = routes[routeKey];
    const note = document.getElementById('route-signal');
    note.hidden = !activeSignal;
    if (activeSignal) {
        const force = forces[activeSignal.key];
        const text = source => escapeHtml(t(source));
        note.innerHTML = `<p><strong>${escapeHtml(describeSignal(activeSignal))}</strong></p>
            <p>${text(force.containment)}</p>
            <p><strong>${text('Typical risk')}${labelSeparator()}</strong>${text(forms[force.form].risk)}</p>`;
    }
    document.getElementById("route-title").textContent = t(route.title);
    document.getElementById("route-summary").textContent = t(route.summary);
    document.getElementById("route-condition").textContent = t(route.condition);
    document.querySelectorAll("[data-route]").forEach((button) => {
        button.setAttribute("aria-pressed", String(button.dataset.route === routeKey));
    });
    applyStaticTranslations(document.getElementById("view-transitions"));
}

export function renderTransitionsView() {
    updateStage(activeStage);
    updateRoute(activeRoute);
    renderTransitionLenses();
}

export function initTransitionsView() {
    document.querySelectorAll("[data-stage]").forEach((button) => {
        button.addEventListener("click", () => updateStage(button.dataset.stage));
    });

    document.querySelectorAll("[data-route]").forEach((button) => {
        button.addEventListener("click", () => {
            clearTransition();
            updateRoute(button.dataset.route);
        });
    });
}
