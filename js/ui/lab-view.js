import { forces, presets, transitionSignal } from "../data/forces.js";
import { renderGovernance, setForceTarget } from './ai-lenses.js';
import { openChapter } from './navigation.js';
import { routes } from "../data/routes.js";
import { showTransition, clearTransition, describeSignal } from "./transitions-view.js";
import { forms } from "../data/forms.js";
import { formLearning } from "../data/learning.js";
import { applyStaticTranslations, getLanguage, t } from "../i18n/i18n.js";
import { localizedAnchors, localizedForceLabels } from "../i18n/localized-labels.js";
import { escapeHtml, structureSvg } from "../core/html.js";

const sliderKeys = Object.keys(forces);
let activePreset = "founding";
let signal = null;
let located = null;
const loadButton = document.createElement('button');
loadButton.id = 'load-related-preset';
loadButton.className = 'studio-button quiet';
loadButton.type = 'button';
loadButton.setAttribute('data-no-translate', '');
loadButton.onclick = () => loadPreset(forces[located].preset);

function showRelatedPreset(key) {
    located = key;
    if (!key) return loadButton.remove();
    const preset = document.querySelector(`[data-preset="${forces[key].preset}"]`);
    loadButton.textContent = t('Load preset: {name}').replace('{name}', preset.textContent);
    document.getElementById(`force-${key}`).after(loadButton);
}

export function locateForce(key) {
    showRelatedPreset(key);
    openChapter('forces', document.getElementById(`force-${key}`));
}

export function suspendLab() {
    const controls = sliderKeys.map(key => document.getElementById(`force-${key}`));
    const values = controls.map(control => control.value);
    const preset = activePreset, related = located;
    return () => {
        controls.forEach((control, i) => control.value = values[i]);
        showRelatedPreset(related);
        updateLab(preset);
    };
}

function lowerInitial(text) {
    return text ? text.charAt(0).toLocaleLowerCase() + text.slice(1) : text;
}

function updateLab(sourcePreset = null) {
    const values = {};
    sliderKeys.forEach((key) => {
        const slider = document.querySelector(`[data-force-slider="${key}"]`);
        values[key] = Number(slider.value);
        document.getElementById(`value-${key}`).textContent = slider.value;
    });

    const max = Math.max(...Object.values(values));
    const leaders = sliderKeys.filter(key => values[key] === max);
    const dominantKey = leaders.length === 1 ? leaders[0] : null;
    const force = forces[dominantKey];
    signal = transitionSignal(values);
    document.getElementById('lab-route').hidden = !signal;
    document.getElementById('lab-signal').textContent = signal
        ? `${describeSignal(signal)} → ${t(routes[force.route].title)}`
        : t('No clear imbalance. No transition suggested.');

    const title = force ? t(forms[force.form].name) : t('No single leading force');
    document.getElementById('lab-title').textContent = title;
    document.getElementById('mobile-lab-title').textContent = title;
    for (const el of document.querySelectorAll('#lab-diagram, .lab-meta, #lab-anchor-copy, #mobile-lab-anchor')) el.hidden = !force;
    setForceTarget(force?.form);
    if (force) renderLeader(force);
    else {
        document.getElementById('lab-summary').textContent = `${max} · ${leaders.map(key => t(forces[key].name)).join(' / ')}`;
        for (const id of ['lab-diagram', 'lab-dominant', 'lab-anchor', 'lab-anchor-copy', 'mobile-lab-anchor']) document.getElementById(id).replaceChildren();
    }
    const anchorKey = force && sliderKeys.find(key => forces[key].name === force.anchor);
    renderForceDiagram(values, dominantKey, anchorKey);
    for (const control of document.querySelectorAll('[data-force-control]')) {
        control.classList.toggle('is-dominant', control.dataset.forceControl === dominantKey);
    }
    activePreset = sourcePreset;
    for (const button of document.querySelectorAll('[data-preset]')) {
        button.setAttribute('aria-pressed', String(button.dataset.preset === sourcePreset));
    }
    applyStaticTranslations(document.getElementById('view-forces'));
}

function renderLeader(force) {
    const language = getLanguage();
    const form = forms[force.form];
    const forceDetail = language === "zh" ? t(force.description) : lowerInitial(t(force.description));
    const separator = language === "zh" || language === "ja" ? "：" : language === "fr" ? " : " : ": ";
    const spacer = language === "zh" || language === "ja" ? "" : " ";
    document.getElementById("lab-summary").textContent =
        `${t("The field currently leans toward")}${spacer}${localizedForceLabels[language][force.name] || t(force.name).toLocaleLowerCase()}${separator}${forceDetail}`;
    document.getElementById("lab-dominant").textContent = t(force.name);
    document.getElementById("lab-anchor").textContent = t(force.anchor);
    document.getElementById("mobile-lab-anchor").textContent =
        `${t("Balance with")}${language === "zh" || language === "ja" || language === "ko" ? "：" : " "}${localizedAnchors[language][force.anchor] || t(force.anchor).toLocaleLowerCase()}`;
    document.getElementById("lab-anchor-copy").innerHTML =
        `<strong>${escapeHtml(t("Containment"))}</strong><br>${escapeHtml(t(force.containment))}`;
    document.getElementById("lab-diagram").innerHTML =
        structureSvg(form.diagram, t(`${form.name} structural signature`), t(formLearning[force.form].diagram));
}

function forceVectorSvg(values, dominantKey, anchorKey) {
    const cx = 120, cy = 120, maxR = 82, minR = 10;
    const start = -90, step = 360 / sliderKeys.length;
    const round = (n) => Math.round(n * 10) / 10;
    const angleAt = (index) => (start + index * step) * Math.PI / 180;

    let resultantX = 0, resultantY = 0;
    const vectors = sliderKeys
        .map((key, index) => {
            const angle = angleAt(index);
            const radius = minR + (values[key] / 100) * (maxR - minR);
            resultantX += Math.cos(angle) * values[key];
            resultantY += Math.sin(angle) * values[key];
            const x = round(cx + Math.cos(angle) * radius);
            const y = round(cy + Math.sin(angle) * radius);
            const ux = Math.cos(angle), uy = Math.sin(angle), px = -uy, py = ux;
            const bx = round(x - ux * 6), by = round(y - uy * 6);
            const state = key === dominantKey ? "is-dominant" : key === anchorKey ? "is-anchor" : "";
            return `<path class="force-vector ${state}" d="M${cx} ${cy} L${x} ${y} M${x} ${y} L${round(bx + px * 3.5)} ${round(by + py * 3.5)} M${x} ${y} L${round(bx - px * 3.5)} ${round(by - py * 3.5)}"/>`;
        })
        .join("");

    const magnitude = Math.hypot(resultantX, resultantY);
    const leanLength = magnitude < 4 ? 0 : Math.min(maxR, Math.round(magnitude / 100 * maxR));
    const leanAngle = Math.atan2(resultantY, resultantX);
    const lean = leanLength
        ? `<path class="force-lean" d="M${cx} ${cy} L${round(cx + Math.cos(leanAngle) * leanLength)} ${round(cy + Math.sin(leanAngle) * leanLength)}"/>`
        : "";

    return `<svg class="force-vector-field" viewBox="0 0 240 240" role="img" aria-label="Force vector field">` +
        `<title>Force vector field</title>` +
        `<circle class="force-gauge" cx="${cx}" cy="${cy}" r="${maxR}"/>` +
        lean +
        vectors +
        `<circle class="force-center" cx="${cx}" cy="${cy}" r="4"/>` +
        `</svg>`;
}

function renderForceDiagram(values, dominantKey, anchorKey) {
    const container = document.getElementById("lab-force-diagram");
    if (!container) return;
    container.innerHTML = forceVectorSvg(values, dominantKey, anchorKey);
}

export function renderLabView() {
    updateLab(activePreset);
    showRelatedPreset(located);
    renderGovernance();
}

export function loadPreset(key) {
    clearTransition();
    const preset = presets[key];
    sliderKeys.forEach((forceKey) => {
        document.querySelector(`[data-force-slider="${forceKey}"]`).value = preset[forceKey];
    });
    updateLab(key);
}

export function initLabView() {
    document.getElementById('lab-route').addEventListener('click', () => {
        if (signal) showTransition(signal);
    });
    document.querySelectorAll("[data-preset]").forEach((button) => {
        button.addEventListener("click", () => loadPreset(button.dataset.preset));
    });

    document.querySelectorAll("[data-force-slider]").forEach((slider) => {
        slider.addEventListener("input", () => {
            clearTransition();
            updateLab();
        });
    });

    document.getElementById("lab-reset").addEventListener("click", () => loadPreset("founding"));
}
