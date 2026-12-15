import { lessonNotes } from "../data/learning.js";
import { t } from "../i18n/i18n.js";
import { forms } from '../data/forms.js';
import { ai } from '../i18n/ai-lenses.js';
import { previewBridge, suspendBridge } from './bridge-view.js';
import { suspendCanvas } from './canvas-view.js';
import { compareForms, inspectForm, suspendForms } from './form-detail.js';
import { loadPreset, suspendLab } from './lab-view.js';
import { suspendTransitions } from './transitions-view.js';
import { suspendLenses } from './ai-lenses.js';
import { suspendAtlas } from './atlas-view.js';
import { openChapter, showView } from './navigation.js';

let preview = null;
let currentView = "bridge";

function openLearningView(view) {
    showView(view);
    const heading = preview && view === "bridge"
        ? document.querySelector("#bridge-workspace h1")
        : document.querySelector(`#view-${view} h1, #view-${view} h2`);
    heading?.setAttribute("tabindex", "-1");
    heading?.focus({ preventScroll: true });
}

export function renderLearningView() {
    const bar = document.getElementById('lesson-bar');
    bar.hidden = !preview;
    if (!preview) return;
    const { guided, form, trigger, title, origin } = preview;
    const source = guided ? t('Guided example') : document.getElementById(`tab-${origin}`).innerText.trim();
    bar.setAttribute('aria-labelledby', 'lesson-source lesson-title');
    bar.querySelector('nav').hidden = !guided;
    document.getElementById('lesson-source').textContent = `${t('Scenario preview')} · ${source}`;
    document.getElementById('lesson-title').textContent = form ? t('Starting form: {name}').replace('{name}', t(forms[form].name))
        : title ? t(title) : trigger.closest('.case-entry').querySelector('.case-marker strong').textContent;
    const result = t('Business choices suggest: {name}').replace('{name}', document.getElementById('bridge-primary').textContent);
    const explanation = form === 'political' ? ai('mixBoundary') : form ? t('The business assumptions can point to a different form.') : '';
    document.getElementById('lesson-note').textContent = guided ? t(lessonNotes[currentView] || lessonNotes.other) : `${result} ${explanation}`;
    document.querySelectorAll("[data-lesson-step]").forEach((button) => {
        if (button.dataset.lessonStep === currentView) button.setAttribute("aria-current", "step");
        else button.removeAttribute("aria-current");
    });
}

function finishPreview(apply = false) {
    if (!preview) return;
    const session = preview;
    preview = null;
    session.finishBridge(apply);
    for (const restore of session.restore) restore();
    renderLearningView();
}

function startPreview(options) {
    finishPreview();
    const guided = options.source === 'guide';
    preview = { ...options, guided, origin: currentView, finishBridge: suspendBridge(),
        restore: [suspendLenses(), suspendAtlas(), suspendForms(), suspendLab(), suspendTransitions(), suspendCanvas(guided)] };
    previewBridge(options);
    if (guided) {
        inspectForm('programmed');
        compareForms('programmed', 'project');
        loadPreset('scaling');
        openLearningView('canvas');
    } else {
        showView('bridge');
        document.querySelector('[data-model-view="primary"]').focus({ preventScroll: true });
    }
}

export function initLearningView() {
    document.addEventListener('atlas:preview', event => startPreview(event.detail));
    document.addEventListener('atlas:before-restore', () => finishPreview());
    document.addEventListener('atlas:result', renderLearningView);
    document.querySelectorAll("[data-start-example]").forEach((trigger) => {
        trigger.addEventListener('click', () => startPreview({ trigger, source: 'guide', preset: 'free', title: 'Google Search' }));
    });
    document.querySelectorAll("[data-learn-target], [data-lesson-step]").forEach((button) => {
        button.addEventListener("click", () => {
            const view = button.dataset.learnTarget || button.dataset.lessonStep;
            if (view === "forms") document.getElementById("form-comparison").open = true;
            openLearningView(view);
        });
    });
    document.getElementById("lesson-close").addEventListener("click", () => {
        const { origin, trigger } = preview;
        finishPreview();
        openChapter(origin, trigger);
    });
    document.getElementById('lesson-apply').addEventListener('click', () => {
        if (!window.confirm(t('Replace the current scenario and assignments with this preview? Other chapters will revert. You can undo this change.'))) return;
        finishPreview(true);
        openChapter('bridge', document.getElementById('bridge-undo'));
    });
    document.addEventListener("atlas:view-change", (event) => {
        currentView = event.detail;
        renderLearningView();
    });
    document.addEventListener("atlas:inspect-form", (event) => {
        inspectForm(event.detail);
        openLearningView("forms");
    });
}
