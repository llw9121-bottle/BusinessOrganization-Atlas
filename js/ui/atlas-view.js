import { forms } from "../data/forms.js";
import { formLearning } from "../data/learning.js";
import { applyStaticTranslations, t } from "../i18n/i18n.js";
import { structureSvg } from "../core/html.js";
import { locateForce } from './lab-view.js';
import { renderMix } from './ai-lenses.js';

let activeAtlasForm = "personal";

function updateInspector(formKey) {
    activeAtlasForm = formKey;
    renderMix(formKey);
    const form = forms[formKey];
    document.getElementById("inspector-number").textContent = `${form.number} · ${t(form.name)}`;
    document.getElementById("inspector-title").textContent = t(form.name);
    document.getElementById("inspector-plain").textContent = t(formLearning[formKey].plain);
    document.getElementById("inspector-archetype").textContent = `${t(form.archetype)} · ${t(form.dominant)}`;
    document.getElementById("inspector-diagram").innerHTML = structureSvg(form.diagram, t(`${form.name} structural signature`), t(formLearning[formKey].diagram));
    document.getElementById("inspector-copy").textContent = t(form.summary);
    document.getElementById("inspector-coordination").textContent = t(form.coordination);
    document.getElementById("inspector-power").textContent = t(form.power);
    document.getElementById("inspector-conditions").textContent = t(form.conditions);
    document.getElementById("inspector-risk").textContent = t(form.risk);

    document.querySelectorAll("[data-form]").forEach((button) => {
        button.setAttribute("aria-pressed", String(button.dataset.form === formKey));
    });
    applyStaticTranslations(document.getElementById("view-atlas"));
}

export function suspendAtlas() {
    const key = activeAtlasForm;
    return () => updateInspector(key);
}

export function renderAtlasView() {
    updateInspector(activeAtlasForm);
}

export function initAtlasView() {
    document.querySelectorAll("[data-form]").forEach((button) => {
        button.addEventListener("click", () => updateInspector(button.dataset.form));
    });

    document.querySelectorAll(".force-chip").forEach((button) => {
        button.addEventListener("click", () => {
            locateForce(button.dataset.force);
        });
    });
}
