import { createInspector, renderInspector } from "./model-inspector.js";
import { initScenarioTools, updatePresentationButton } from './scenario-tools.js';
import { forms } from "../data/forms.js";
import { forces } from "../data/forces.js";
import { locateForce } from "./lab-view.js";
import { suspendDrill } from './ai-lenses.js';
import { formLearning } from "../data/learning.js";
import { modelProfiles } from "../data/model-profiles.js";
import { bridgeGroups, bridgePresets, bridgeTensionRules, bridgeTrials } from "../data/bridge.js";
import { applyStaticTranslations, getLanguage, labelSeparator, sentenceSeparator, t } from "../i18n/i18n.js";
import { escapeHtml } from "../core/html.js";
import { diagrams } from "../data/diagrams.js";
import { organizationModels, modelDelta, unitRole } from "../data/organization-models.js";
import { OrganizationModelRenderer } from "./organization-model-renderer.js";
import { calculationLines, describeInputs } from './canvas-calculation.js';
import { experimentSummary } from './canvas-experiments.js';
import { renderReview, comparisonSummary } from './canvas-review.js';
import { createTaskEditor } from './organization-impact.js';
import { matchBridge } from '../data/bridge-match.js';

const bridgeGroupOrder = ["customer", "value", "economics", "boundary"];
export const groupLabels = { customer: "Who do you serve?", value: "What must you excel at?", economics: "How is the work funded?", boundary: "Where does the work happen?" };
let currentResult = null;
let canvasCalculation = null;
let savedScenario = null;
let previousScenario = null;
let modelView = "primary";
let modelRenderer = null;
let taskEditor;
let comparisonModels = [];
const bridgeSelection = {
    customer: "multi_sided",
    value: "access_network",
    economics: "free_subsidy",
    boundary: "open"
};

function selectedBridgeOption(group) {
    return bridgeGroups[group].options[bridgeSelection[group]];
}

function matchedBridgeTensions(presetKey, primary) {
    const matches = [];
    if (presetKey) {
        const presetTension = bridgeTensionRules.find((rule) => rule.id === bridgePresets[presetKey].tensionId);
        if (presetTension) matches.push(presetTension);
    }
    bridgeTensionRules.forEach((rule) => {
        const matched = Object.entries(rule.when).every(([group, accepted]) => accepted.includes(bridgeSelection[group]));
        if (matched && !matches.some((existing) => existing.id === rule.id)) matches.push(rule);
    });
    if (!matches.length) {
        const profile = modelProfiles[primary];
        return [{
            id: `profile-${primary}`,
            title: "Current model tension",
            body: profile.tension,
            response: profile.response,
            whatIf: profile.whatIf
        }];
    }
    return matches.slice(0, 2);
}

function structureResolutionSvg(ranked, maxScore) {
    const loadYs = [40, 72, 104, 136];
    const slotYs = [36, 92, 148];
    const slotH = 48;
    const centers = slotYs.map((y) => y + slotH / 2);
    const stateOf = (index) => (index === 0 ? "is-primary" : index === 1 ? "is-adjacent" : "is-candidate");

    const loads = loadYs
        .map((y) => `<path class="load-arrow" d="M14 ${y} H92 M92 ${y} L84 ${y - 4} M92 ${y} L84 ${y + 4}"/>`)
        .join("");
    const memberNodes = loadYs.map((y) => `<circle class="reaction-node" cx="106" cy="${y}" r="2.5"/>`).join("");
    const links = ranked
        .map((item, index) => `<path class="support-link ${stateOf(index)}" d="M106 ${centers[index]} H150"/>`)
        .join("");
    const slots = ranked
        .map((item, index) => {
            const { formKey, value } = item;
            const slotY = slotYs[index];
            const barW = Math.round(130 * value / maxScore);
            const rank = ranked.findIndex((item) => item.value === value) + 1;
            return `<g class="frame-slot ${stateOf(index)}">` +
                `<rect class="slot-frame" x="150" y="${slotY}" width="238" height="${slotH}" rx="4"/>` +
                `<text class="rank" x="166" y="${slotY + 26}" text-anchor="middle">${rank}</text>` +
                `<g class="frame-glyph" transform="translate(180, ${slotY + 6}) scale(0.14)">${diagrams[formKey]}</g>` +
                `<rect class="score-track" x="252" y="${slotY + 20}" width="130" height="4"/>` +
                `<rect class="score-fill" x="252" y="${slotY + 20}" width="${barW}" height="4"/>` +
                `</g>`;
        })
        .join("");

    return `<svg class="structure-resolution" viewBox="0 0 400 220" aria-hidden="true">` +
        `<path class="reaction-member" d="M106 40 V172"/>` +
        memberNodes +
        loads +
        links +
        slots +
        `</svg>`;
}

function renderStructureResolution(ranked, presetKey) {
    const container = document.getElementById("bridge-structure-diagram");
    const reason = bridgePresets[presetKey]?.rationale;
    const scores = ranked.map(({ formKey, value }) => {
        const tied = getLanguage() === 'zh' && ranked.filter(item => item.value === value).length > 1;
        return `<li>${escapeHtml(t(forms[formKey].name))}${labelSeparator()}${value}${tied ? `（${t('Tied')}）` : ''}</li>`;
    }).join("");
    container.innerHTML = (reason ? `<p>${escapeHtml(t(reason))}</p>` : "") +
        `<h4>${escapeHtml(t("Rule scores · sum of four choices"))}</h4>` +
        structureResolutionSvg(ranked, Math.max(1, ranked[0].value)) + `<ul>${scores}</ul>`;
}

const text = source => escapeHtml(t(source));

function calculationCell({ calculation }) {
    if (!calculation) return '–';
    const [title, balance, ...timing] = calculationLines(calculation);
    const trial = experimentSummary(calculation.key, calculation.values).map(({ text, loss }) =>
        `<span${loss ? ' class="calc-loss"' : ''}>${escapeHtml(text)}</span>`).join('');
    const lines = items => items.map(item => `<span>${escapeHtml(item)}</span>`).join('');
    return `<div class="compare-numbers"><strong>${escapeHtml(title)}</strong>${lines([balance])}${trial}${lines(timing)}
        <details><summary>${text('Business assumptions')}</summary>${lines(describeInputs(calculation))}</details></div>`;
}

function comparisonTable(a, b) {
    const rows = [
        ["Business model", s => {
            const choices = bridgeGroupOrder.map(group => text(bridgeGroups[group].options[s.selection[group]].label));
            return `<strong>${text(bridgePresets[s.presetKey]?.label || "Custom scenario")}</strong>${choices.join(' · ')}`;
        }],
        ...(a.calculation || b.calculation ? [['Monthly example (CNY)', calculationCell]] : []),
        ["Organizational form", s => `<strong>${text(forms[s.primary].name)}</strong>${text("Also consider")}${labelSeparator()}${text(forms[s.adjacent].name)}`],
        ["Decision making", s => text(forms[s.primary].power)],
        ["Coordination mechanism", s => text(forms[s.primary].coordination)],
        ["Main advantage", s => text(modelProfiles[s.primary].value)],
        ["Key risk", s => text(s.tension.body)],
        ["Management focus", s => text(s.tension.response)]
    ];
    return `<table class="scenario-matrix" aria-label="${text('Your comparison')}">
        <thead><tr><td></td><th scope="col">A · ${text('Saved scenario')}</th><th scope="col">B · ${text('Current scenario')}</th></tr></thead>
        <tbody>${rows.map(([label, value]) => {
            const before = value(a), after = value(b);
            return `<tr><th scope="row">${text(label)}</th><td>${before}</td><td${before !== after ? ' class="changed"' : ''}>${after}</td></tr>`;
        }).join('')}</tbody></table>`;
}

function describeDelta([a,b]) {
    if (a.modelKey === b.modelKey) return `<p>${text('Same primary form')}</p>`;
    const rows = [
        ['Changed units', a.content.delta.changed.map(i => `${a.unitName(i)} → ${b.unitName(i)}`)]
    ];
    [a,b].forEach((renderer, i) => {
        const { exclusive, links } = renderer.content.delta;
        const model = organizationModels[renderer.modelKey];
        rows.push([i ? 'Added units' : 'Removed units', exclusive.map(n => renderer.unitName(n))]);
        rows.push([i ? 'Added links' : 'Removed links', links.map(([x,y]) => {
            const report = model.reporting.some(([m,r]) => m === x && r === y);
            return report ? `${renderer.unitName(y)} · ${t('Reports to')}${labelSeparator()}${renderer.unitName(x)}`
                : `${renderer.unitName(x)} ↔ ${renderer.unitName(y)}`;
        })]);
    });
    const changes = rows.filter(([,items]) => items.length);
    return `<details><summary>${changes.map(([label,items]) => `${text(label)}${labelSeparator()}${items.length}`).join(' · ')}</summary>
        <dl>${changes.map(([label,items]) => `<div><dt>${text(label)}</dt><dd>${items.map(escapeHtml).join(' · ')}</dd></div>`).join('')}</dl></details>`;
}

function renderModelPair(panel) {
    const sides = ['A', 'B'];
    if (!comparisonModels.length) {
        panel.innerHTML = `<h3></h3><div class="compare-switch" role="group">
            ${sides.map(side => `<button type="button" data-compare-side="${side}" aria-controls="compare-${side}"></button>`).join('')}
            </div><div class="compare-models">${sides.map(side => `<figure id="compare-${side}">
                <figcaption><span></span><strong></strong></figcaption><div class="compare-viewport"></div></figure>`).join('')}</div>
            <div class="compare-tools" role="group" hidden><span></span></div>
            <div class="compare-delta"></div><div class="compare-details"></div>`;
        const buttons = panel.querySelectorAll('[data-compare-side]');
        const figures = panel.querySelectorAll('figure');
        function selectSide(index) {
            buttons.forEach((button, i) => {
                button.setAttribute('aria-pressed', String(i === index));
                figures[i].classList.toggle('is-active', i === index);
            });
        }
        buttons.forEach((button, i) => button.addEventListener('click', () => selectSide(i)));
        selectSide(1);
        const tools = panel.querySelector('.compare-tools');
        comparisonModels = Array.from(figures, (figure, i) => new OrganizationModelRenderer({
            viewport: figure.querySelector('.compare-viewport'),
            onNavigate: (zoom, rotation) => comparisonModels[1-i].setView(zoom, rotation),
            onModeChange: ready => {
                if (!ready) comparisonModels[1-i].useFallback();
                tools.hidden = comparisonModels.some(model => model.isFallback);
            }
        }));
        tools.addEventListener('click', event => {
            const action = event.target.closest('button')?.dataset.pairAction;
            if (!action) return;
            const [model] = comparisonModels;
            if (action === 'reset') model.navigate(1, { x: 0, y: 0 });
            if (action === 'rotate') model.navigate(model.zoom, { ...model.rotation, y: model.rotation.y + Math.PI / 8 });
            if (action === 'in' || action === 'out') model.navigate(model.zoom + (action === 'in' ? .12 : -.12));
        });
    }
    const tools = panel.querySelector('.compare-tools');
    tools.setAttribute('aria-label', t('Synchronized views'));
    tools.innerHTML = `<span>${text('Synchronized views')}</span>` + [
        ['rotate','Rotate model','rotate-3d'], ['in','Zoom in','zoom-in'], ['out','Zoom out','zoom-out'], ['reset','Reset view','rotate-ccw']
    ].map(([action,title,icon]) => `<button type="button" data-pair-action="${action}" aria-label="${text(title)}" title="${text(title)}"><img src="assets/vendor/lucide/${icon}.svg" alt=""></button>`).join('');
    panel.querySelector('h3').textContent = t('Your comparison');
    panel.querySelector('.compare-switch').setAttribute('aria-label', t('Compare scenarios'));
    comparisonModels.forEach((renderer, i) => {
        const scenario = i ? currentResult : savedScenario;
        const title = `${sides[i]} · ${t(i ? 'Current scenario' : 'Saved scenario')}`;
        const form = t(forms[scenario.primary].name);
        panel.querySelector(`[data-compare-side="${sides[i]}"]`).textContent = title;
        const caption = renderer.viewport.previousElementSibling;
        caption.querySelector('span').textContent = title;
        caption.querySelector('strong').textContent = form;
        const label = `${title}${labelSeparator()}${form}`;
        const model = organizationModels[scenario.primary];
        const other = organizationModels[(i ? savedScenario : currentResult).primary];
        renderer.render(scenario.primary, { label, canvasLabel: label, roles: model.roles.map(t),
            delta: modelDelta(model, other), highlight: i ? '#b02a1e' : '#1f5c8a' });
    });
    panel.querySelector('.compare-delta').innerHTML = describeDelta(comparisonModels);
}

function reportingLines(model) {
    const lines = model.reporting.map(([manager, report]) =>
        `${text(model.roles[unitRole(report)])} → ${text(model.roles[unitRole(manager)])}`);
    return [...new Set(lines)].join(' · ') || text('No direct supervisor');
}

function adjustmentAdvice(a, b, changes) {
    const before = organizationModels[a.primary], after = organizationModels[b.primary];
    const row = (label, body) => `<div><dt>${text(label)}</dt><dd>${body}</dd></div>`;
    const decisions = model => model.decisionRoles.map(i => text(model.roles[i])).join(' · ');
    const rows = changes.map(group => {
        const options = bridgeGroups[group].options;
        const from = options[a.selection[group]], to = options[b.selection[group]];
        return row(groupLabels[group], `${text(from.label)} → <strong>${text(to.label)}</strong><p>${text(to.insight)}</p>`);
    });
    if (before === after) {
        rows.push(row('Reporting lines', text('Keep the reporting lines for now. Test the new operating rules first.')));
        rows.push(row('Management risk', text(b.tension.body)));
        rows.push(row('A small experiment to try', changes.map(group => `<p>${text(bridgeTrials[group])}</p>`).join('')));
    } else {
        const incoming = after.decisionRoles.filter(i => !before.decisionRoles.includes(i) || before.roles[i] !== after.roles[i]);
        const owners = incoming.length ? incoming : after.decisionRoles;
        rows.push(row('Decision makers', `${decisions(before)} → <strong>${decisions(after)}</strong>` +
            owners.map(i => `<p>${text(after.descriptions[i])}</p>`).join('')));
        if (reportingLines(before) !== reportingLines(after)) {
            rows.push(row('Reporting lines', `A · ${reportingLines(before)}<br>B · ${reportingLines(after)}`));
        }
        rows.push(row('Collaboration', text(after.flow)));
        rows.push(row('Management risk', owners.map(i => `<p>${text(after.roles[i])}${labelSeparator()}${text(after.risks[i])}</p>`).join('')));
        rows.push(row('A small experiment to try', text(modelProfiles[b.primary].response)));
    }
    return `<section class="compare-advice"><h3>A → B · ${text('Organization design response')}</h3><dl>${rows.join('')}</dl></section>`;
}

function updateComparisonControls() {
    const pinned = taskEditor?.pinned;
    const hasBaseline = pinned || Boolean(savedScenario);
    document.getElementById('scenario-comparison').hidden = !savedScenario || pinned;
    document.querySelector('.comparison-baseline').hidden = !hasBaseline;
    document.getElementById('baseline-name').textContent = pinned
        ? `A · ${t('Delegation comparison')}`
        : savedScenario ? `A · ${t('Saved scenario')}${labelSeparator()}${t(forms[savedScenario.primary].name)}` : '';
    const compare = document.getElementById('bridge-compare');
    compare.hidden = !hasBaseline;
    compare.setAttribute('aria-controls', pinned ? 'task-comparison' : 'scenario-comparison');
    document.getElementById('bridge-save').hidden = hasBaseline;
}

function renderScenarioComparison() {
    const panel = document.getElementById("scenario-comparison");
    updateComparisonControls();
    const changes = savedScenario && bridgeGroupOrder.filter(group => savedScenario.selection[group] !== bridgeSelection[group]);
    const numbersChanged = savedScenario && JSON.stringify(savedScenario.calculation) !== JSON.stringify(canvasCalculation);
    if (!changes?.length && !numbersChanged) {
        comparisonModels.forEach(renderer => renderer.dispose());
        comparisonModels = [];
        panel.innerHTML = savedScenario ? `<h3>${text('Your comparison')}</h3><p>${text('Saved. Change one choice to see what follows.')}</p>` : '';
        return;
    }
    renderModelPair(panel);
    panel.querySelector('.compare-details').innerHTML = (numbersChanged ? comparisonSummary(savedScenario, currentResult) : '') +
        comparisonTable(savedScenario, currentResult) +
        (changes.length ? adjustmentAdvice(savedScenario, currentResult, changes) : '');
}

function renderInspection() {
    const key = currentResult[modelView];
    const form = forms[key];
    const tension = modelView === "primary" ? currentResult.tension : modelProfiles[key];
    document.querySelectorAll("[data-model-view]").forEach((button) => {
        button.setAttribute("aria-pressed", String(button.dataset.modelView === modelView));
    });
    modelRenderer ??= createInspector(document.querySelector("#view-bridge .scenario-figure"));
    renderInspector(modelRenderer, key);
    taskEditor ??= createTaskEditor(modelRenderer, updateComparisonControls);
    taskEditor.showForm(key);
    renderReview(canvasCalculation, key);
    updatePresentationButton();
    const conclusion = t(formLearning[key].plain);
    document.getElementById("bridge-plain").textContent = conclusion;
    document.querySelector('.stage-conclusion').textContent = conclusion;
    document.getElementById("bridge-dominant").textContent = t(form.dominant);
    document.getElementById("bridge-anchor").textContent = t(form.anchor);
    document.getElementById("bridge-power").textContent = t(form.power);
    document.getElementById("bridge-experiment").textContent = t(tension.response);
    document.getElementById("bridge-risk").textContent = t(tension.body ?? tension.tension);
    if (!taskEditor.active) document.getElementById("bridge-announcement").textContent = `${t(form.name)}${sentenceSeparator()}${t(tension.response)}`;
}

function renderChange() {
    const undo = document.getElementById("bridge-undo");
    undo.hidden = !previousScenario;
    undo.textContent = t(previousScenario?.hadTask ? 'Undo and restore assignments' : 'Undo change');
    const changed = previousScenario && bridgeGroupOrder.filter((group) =>
        previousScenario.selection[group] !== bridgeSelection[group]);
    const label = document.getElementById("bridge-change");
    const impact = document.getElementById("bridge-impact");
    if (!changed?.length) {
        label.textContent = t("Coordination needs");
        impact.textContent = t(currentResult.summary);
        return;
    }
    const before = previousScenario.primary;
    const after = currentResult.primary;
    label.textContent = before === after ? t("Same primary form") : `${t(forms[before].name)} → ${t(forms[after].name)}`;
    if (changed.length === 1) {
        const group = changed[0];
        const oldOption = bridgeGroups[group].options[previousScenario.selection[group]];
        const option = selectedBridgeOption(group);
        impact.textContent = `${t(oldOption.label)} → ${t(option.label)}${labelSeparator()}${t(option.insight)}`;
    } else {
        impact.textContent = t(currentResult.summary);
    }
}

export function updateBridge() {
    const calculated = matchBridge(bridgeSelection);
    const { presetKey: activeBridgePreset, primary, adjacent } = calculated;
    const presetSelect = document.getElementById("scenario-preset-select");
    presetSelect.value = activeBridgePreset ?? "";
    presetSelect.previousElementSibling.textContent = t(bridgePresets[activeBridgePreset]?.label ?? 'Custom scenario');
    document.querySelectorAll("[data-bridge-preset]").forEach((button) => {
        button.setAttribute("aria-pressed", String(button.dataset.bridgePreset === activeBridgePreset));
    });
    document.querySelectorAll("select[data-bridge-group]").forEach((field) => {
        const group = field.dataset.bridgeGroup;
        field.value = bridgeSelection[group];
        field.classList.toggle("has-changed", Boolean(previousScenario && previousScenario.selection[group] !== field.value));
        const option = selectedBridgeOption(group);
        field.previousElementSibling.textContent = t(option.label);
        document.getElementById(`bridge-link-${group}-label`).textContent = t(option.label);
        document.getElementById(`bridge-link-${group}`).textContent = t(option.insight);
    });

    const preset = bridgePresets[activeBridgePreset];
    document.querySelector('[data-model-view="primary"] span').textContent = getLanguage() === 'zh'
        ? t(preset ? 'Case recommendation' : 'Based on your choices') : t('Primary form');
    const profile = modelProfiles[primary];
    const strainsPrimary = bridgeGroupOrder.some((group) => selectedBridgeOption(group).strains?.includes(primary));
    const fitState = preset?.fitState ||
        (strainsPrimary ? "Needs a combination" : calculated.spread <= 2 ? "Hybrid opportunity" : "Natural fit");
    const tensions = matchedBridgeTensions(activeBridgePreset, primary);
    currentResult = { primary, adjacent, presetKey: activeBridgePreset, selection: { ...bridgeSelection }, tension: tensions[0], summary: preset?.summary || profile.fit };
    currentResult.calculation = canvasCalculation;
    document.getElementById("bridge-primary").textContent = t(forms[primary].name);
    document.dispatchEvent(new CustomEvent('atlas:result'));
    document.getElementById("bridge-adjacent").textContent = t(forms[adjacent].name);
    document.getElementById("bridge-fit-state").textContent = preset ? `${t("Case interpretation")} · ${t(fitState)}` : t(fitState);
    document.getElementById("bridge-fit-summary").textContent = t(currentResult.summary);
    renderStructureResolution(calculated.ranked, activeBridgePreset);
    document.getElementById("bridge-tension-list").innerHTML = tensions.map((tension) => `
        <article class="bridge-tension">
          <h3>${escapeHtml(t(tension.title))}</h3>
          <p>${escapeHtml(t(tension.body))}</p>
          <p class="response"><strong>${escapeHtml(t("Organization design response"))}${labelSeparator()}</strong>${escapeHtml(t(tension.response))}</p>
        </article>
      `).join("");
    document.getElementById("bridge-whatif-text").textContent = t(tensions[0].whatIf || profile.whatIf);
    renderInspection();
    renderChange();
    if (canvasCalculation) {
        const line = document.createElement('span');
        line.className = 'bridge-calculation';
        line.textContent = `${t('Monthly example (CNY)')} · ${calculationLines(canvasCalculation).join(' · ')}`;
        document.getElementById('bridge-impact').append(line);
    }
    renderScenarioComparison();
    applyStaticTranslations(document.getElementById("view-bridge"));
}

function detachAssignments() {
    const resumeDrill = suspendDrill();
    const resumeEditor = taskEditor?.suspend();
    return () => {
        resumeEditor?.();
        resumeDrill?.();
    };
}

function setScenario(selection, remember = false, view = 'primary', calculation) {
    const changed = bridgeGroupOrder.some((group) => selection[group] !== bridgeSelection[group]);
    if (calculation === undefined) calculation = remember && !changed ? canvasCalculation : null;
    if (remember && !changed && JSON.stringify(calculation) === JSON.stringify(canvasCalculation)) return;
    const disclaimer = document.getElementById('case-disclaimer');
    previousScenario = remember ? { ...currentResult, view: modelView, caseVisible: !disclaimer.hidden,
        hadTask: changed && taskEditor.active, resume: changed ? detachAssignments() : null } : null;
    if (!remember) taskEditor?.close();
    if (changed || !remember) disclaimer.hidden = true;
    canvasCalculation = calculation;
    if (changed || !remember) modelView = view;
    Object.assign(bridgeSelection, selection);
    updateBridge();
}

export function restoreScenario({ selection, view, calculation = null, delegation }) {
    document.dispatchEvent(new CustomEvent('atlas:before-restore'));
    setScenario(selection, false, view, calculation);
    document.dispatchEvent(new CustomEvent('atlas:restore-calculation', { detail: calculation }));
    modelRenderer.resetInspection();
    if (delegation) taskEditor.restore(delegation);
}

// Keep the live editor and its histories out of the temporary example.
export function suspendBridge() {
    const result = currentResult, view = modelView, undo = previousScenario, baseline = savedScenario;
    const disclaimer = document.getElementById('case-disclaimer');
    const hidden = disclaimer.hidden;
    const restoreInspection = modelRenderer.captureInspection();
    const hadTask = taskEditor.active;
    const resume = detachAssignments();
    savedScenario = null;
    return apply => {
        savedScenario = baseline;
        if (apply) {
            previousScenario = { ...result, view, hadTask, resume: () => { restoreInspection(); resume(); }, caseVisible: !hidden };
            updateBridge();
            return;
        }
        setScenario(result.selection, false, view, result.calculation);
        previousScenario = undo;
        disclaimer.hidden = hidden;
        updateBridge();
        restoreInspection();
        resume();
    };
}

export function previewBridge({ preset, form, source }) {
    setScenario(form ? modelProfiles[form].selection : bridgePresets[preset].selection);
    document.getElementById('case-disclaimer').hidden = source !== 'cases';
    modelRenderer.resetInspection();
}

export function editBridgeChoice(group, value, calculation) {
    setScenario({ ...bridgeSelection, [group]: value }, true, 'primary', calculation);
}

export function initBridgeView() {
    initScenarioTools(() => ({ result: currentResult, baseline: savedScenario, view: modelView,
        renderer: modelRenderer, delegation: taskEditor?.snapshot() }), restoreScenario);
    const picker = document.getElementById("scenario-preset-select");
    for (const [key, preset] of Object.entries(bridgePresets)) {
        picker.add(new Option(preset.label, key));
    }
    picker.addEventListener("change", () => setScenario(bridgePresets[picker.value].selection, true));
    document.getElementById("bridge-save").addEventListener("click", () => {
        if (taskEditor.active) return taskEditor.pin();
        savedScenario = currentResult;
        renderScenarioComparison();
        document.getElementById("bridge-compare").focus({ preventScroll: true });
        document.getElementById("bridge-announcement").textContent = t("Saved. Change one choice to see what follows.");
    });
    document.getElementById("bridge-compare").addEventListener("click", () => {
        const panel = document.getElementById(taskEditor.pinned ? 'task-comparison' : 'scenario-comparison');
        panel.focus({ preventScroll: true });
        panel.scrollIntoView({ block: "start" });
    });
    document.getElementById("bridge-clear").addEventListener("click", () => {
        if (taskEditor.pinned) return taskEditor.clear();
        savedScenario = null;
        renderScenarioComparison();
        document.getElementById("bridge-save").focus({ preventScroll: true });
    });
    document.getElementById("bridge-open-form").addEventListener("click", () => {
        document.dispatchEvent(new CustomEvent("atlas:inspect-form", { detail: currentResult[modelView] }));
    });
    document.getElementById('bridge-open-forces').addEventListener('click', () => {
        const key = Object.keys(forces).find(key => forces[key].form === currentResult[modelView]);
        locateForce(key);
    });
    document.querySelectorAll("[data-model-view]").forEach((button) => {
        button.addEventListener("click", () => {
            modelView = button.dataset.modelView;
            renderInspection();
        });
    });
    document.querySelectorAll("select[data-bridge-group]").forEach((field) => {
        // The native picker stays interactive; its visible value can wrap on narrow screens.
        const value = document.createElement("span");
        value.className = "scenario-value";
        value.setAttribute("aria-hidden", "true");
        value.setAttribute("data-no-translate", "");
        field.before(value);
        field.addEventListener("change", () => {
            editBridgeChoice(field.dataset.bridgeGroup, field.value);
        });
    });
    document.querySelectorAll("[data-bridge-preset]").forEach((button) => {
        button.addEventListener("click", () => setScenario(bridgePresets[button.dataset.bridgePreset].selection, true));
    });
    document.getElementById('bridge-reset').addEventListener('click', () => {
        setScenario(bridgePresets.multi_sided.selection, true, 'primary', null);
        document.getElementById('case-disclaimer').hidden = true;
    });
    document.getElementById("bridge-undo").addEventListener("click", () => {
        const prior = previousScenario;
        if (prior.resume) {
            setScenario(prior.selection, false, prior.view, prior.calculation);
            prior.resume();
        } else {
            previousScenario = null;
            canvasCalculation = prior.calculation;
            updateBridge();
        }
        document.getElementById('case-disclaimer').hidden = !prior.caseVisible;
        document.querySelector(`[data-model-view="${modelView}"]`).focus({ preventScroll: true });
    });
}
