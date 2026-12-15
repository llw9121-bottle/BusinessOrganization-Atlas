import { forms } from "../data/forms.js";
import { formLearning } from "../data/learning.js";
import { modelProfiles } from "../data/model-profiles.js";
import { applyStaticTranslations, getLanguage, t } from "../i18n/i18n.js";
import { escapeHtml, structureSvg } from "../core/html.js";
import { previewScenario } from './navigation.js';
import { createInspector, renderInspector } from "./model-inspector.js";
import { markFormRoles, renderFormLens } from './ai-lenses.js';

let activeFormDetail = "personal";
const chineseBookNames = {
    personal: '个人事业型组织', programmed: '程序化机器型组织', professional: '专家聚合型组织',
    project: '项目先锋型组织', divisional: '事业部制组织', community: '社群型组织', political: '政治角斗场'
};
let inspector;
let restoreInspection;
const signature = document.getElementById('detail-diagram');
// Capture untranslated controls before Bridge attaches its canvas and node data.
const figure = document.querySelector('#view-bridge .scenario-figure').cloneNode(true);
figure.querySelectorAll('[id]').forEach(element => element.id = `detail-${element.id}`);
figure.querySelector('select').setAttribute('aria-controls', figure.querySelector('figcaption').id);

function renderDetailModel() {
    if (document.getElementById('view-forms').hidden) return;
    const boundary = activeFormDetail === 'political';
    signature.hidden = !boundary;
    document.getElementById('detail-boundary').hidden = !boundary;
    figure.hidden = boundary;
    if (boundary) {
        inspector?.stopDrawing();
        const form = forms.political;
        signature.innerHTML = structureSvg(form.diagram, t(`${form.name} structural signature`), t(formLearning.political.diagram));
        return;
    }
    if (!inspector) {
        signature.after(figure);
        applyStaticTranslations(figure);
        inspector = createInspector(figure);
    }
    renderInspector(inspector, activeFormDetail);
    restoreInspection?.();
    restoreInspection = null;
    markFormRoles(activeFormDetail);
}

function updateFormDetail(formKey) {
    activeFormDetail = formKey;
    const form = forms[formKey];
    const language = getLanguage();
    document.getElementById("detail-number").textContent = language === 'zh'
        ? `形态 ${form.number} · 书中称“${chineseBookNames[formKey]}”`
        : `${t("Form")} ${form.number} / ${t(form.archetype)}`;
    const chapterNumber = form.chapter.replace(/\D/g, "");
    document.querySelector("#view-forms .detail-topline span:last-child").textContent =
        language === "zh" ? `第 ${chapterNumber} 章` :
            language === "ja" ? `第${chapterNumber}章` :
                language === "ko" ? `${chapterNumber}장` :
                    `${t("Chapter")} ${chapterNumber}`;
    document.getElementById("detail-title").textContent = t(form.name);
    document.getElementById("detail-plain").textContent = t(formLearning[formKey].plain);
    document.getElementById("detail-lead").textContent = t(form.summary);
    renderDetailModel();
    renderFormLens(formKey);
    document.getElementById("detail-dominant").textContent = t(form.dominant);
    document.getElementById("detail-anchor").textContent = t(form.anchor);
    document.getElementById("detail-balance").textContent = t(form.balance);
    document.getElementById("detail-coordination").textContent = t(form.coordination);
    document.getElementById("detail-power").textContent = t(form.power);
    document.getElementById("detail-conditions").textContent = t(form.conditions);
    document.getElementById("detail-risk").textContent = t(form.risk);
    document.getElementById("detail-examples").textContent = t(form.examples);
    document.getElementById("detail-remember").textContent = t(form.remember);
    const profile = modelProfiles[formKey];
    document.getElementById("mirror-customer").textContent = t(profile.customer);
    document.getElementById("mirror-value").textContent = t(profile.value);
    document.getElementById("mirror-activity").textContent = t(profile.activity);
    document.getElementById("mirror-economics").textContent = t(profile.economics);
    document.getElementById("mirror-boundary").textContent = t(profile.boundary);
    document.getElementById("mirror-tension").textContent = t(profile.tension);

    document.querySelectorAll("[data-form-index]").forEach((button) => {
        button.setAttribute("aria-current", String(button.dataset.formIndex === formKey));
    });
    applyStaticTranslations(document.getElementById("view-forms"));
}

export function suspendForms() {
    const key = activeFormDetail;
    const comparison = document.getElementById('form-comparison');
    const expanded = comparison.open;
    const picks = ['a', 'b'].map(side => document.getElementById(`compare-form-${side}`).value);
    const resume = restoreInspection ?? inspector?.captureInspection();
    restoreInspection = null;
    return () => {
        restoreInspection = key === 'political' ? null : resume;
        updateFormDetail(key);
        compareForms(...picks);
        comparison.open = expanded;
    };
}

export function inspectForm(formKey) {
    if (formKey !== activeFormDetail) restoreInspection = null;
    if (forms[formKey]) updateFormDetail(formKey);
}

function renderComparison() {
    const keys = [document.getElementById("compare-form-a").value, document.getElementById("compare-form-b").value];
    document.getElementById("form-comparison-grid").innerHTML = keys.map((key) => {
        const form = forms[key];
        return `<article><span class="studio-label">${escapeHtml(t(formLearning[key].plain))}</span><h3>${escapeHtml(t(form.name))}</h3>
            ${structureSvg(form.diagram, t(`${form.name} structural signature`))}
            <dl>${[["Who decides?", form.power], ["How is work coordinated?", form.coordination], ["Works when", form.conditions], ["Watch for", form.risk]].map(([label, value]) =>
                `<div><dt>${escapeHtml(t(label))}</dt><dd>${escapeHtml(t(value))}</dd></div>`).join("")}</dl></article>`;
    }).join("");
}

export function compareForms(firstKey, secondKey) {
    if (!forms[firstKey] || !forms[secondKey]) return;
    document.getElementById("compare-form-a").value = firstKey;
    document.getElementById("compare-form-b").value = secondKey;
    renderComparison();
}

export function renderFormDetail() {
    updateFormDetail(activeFormDetail);
    const selectors = [document.getElementById("compare-form-a"), document.getElementById("compare-form-b")];
    selectors.forEach((select, index) => {
        const current = select.value || (index ? "project" : "professional");
        select.innerHTML = Object.entries(forms).map(([key, form]) => `<option value="${key}">${escapeHtml(t(form.name))}</option>`).join("");
        select.value = current;
    });
    renderComparison();
}

export function initFormDetail() {
    document.addEventListener('atlas:view-change', event => {
        if (event.detail === 'forms') renderDetailModel();
    });
    ["compare-form-a", "compare-form-b"].forEach((id) => document.getElementById(id).addEventListener("change", renderComparison));
    document.querySelectorAll("[data-form-index]").forEach((button) => {
        button.addEventListener("click", () => updateFormDetail(button.dataset.formIndex));
    });

    document.getElementById("mirror-explore").addEventListener("click", ({ currentTarget }) => {
        previewScenario(currentTarget, { source: 'forms', form: activeFormDetail });
    });
}
