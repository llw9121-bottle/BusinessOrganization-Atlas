import { ai } from '../i18n/ai-lenses.js';
import { t } from '../i18n/i18n.js';
import { escapeHtml, structureSvg } from '../core/html.js';
import { forms } from '../data/forms.js';
import { forces } from '../data/forces.js';
import { organizationModels } from '../data/organization-models.js';
import { canvasBlocks } from '../data/canvas-blocks.js';
import { canvasConnections } from '../data/learning.js';
import { openChapter } from './navigation.js';
import { exceptionRole, createPilot, pilotChecks, recoverySteps } from '../data/ai-pilot.js';
import { matters, rights } from '../data/organization-impact.js';
import { renderCapability, renderKnowledge, renderPower, renderEvolution, suspendEvolution } from './ai-evolution.js';

const byId = id => document.getElementById(id);
const copy = key => escapeHtml(ai(key));
const text = key => escapeHtml(t(key));
const risk = key => `<p class="ai-risk"><b>${copy('tension')}</b> ${copy(key + 'Risk')}</p>`;

function options(id, keys, selected, change) {
    const group = byId(id);
    if (!group.children.length) {
        group.setAttribute('role', 'group');
        for (const key of keys) {
            const button = document.createElement('button');
            button.type = 'button';
            button.dataset.lensChoice = key;
            group.append(button);
        }
    }
    group.setAttribute('aria-label', ai(keys[0] === 'original' ? 'ai' : 'configuration'));
    for (const button of group.children) {
        const key = button.dataset.lensChoice;
        button.textContent = ai(key);
        button.setAttribute('aria-pressed', String(key === selected));
        button.onclick = () => change(key);
    }
}

let canvasMode = 'original';
const compactCanvas = matchMedia('(max-width: 620px)');
function placeCanvasNote(key) {
    const board = document.querySelector('.bmc-board');
    const note = byId('ai-canvas');
    if (!compactCanvas.matches || note.hidden) {
        if (note.parentElement === board) board.after(note);
        return;
    }
    // Two pairs of blocks share a row on the compact board.
    const last = { activities: 'resources', relationships: 'channels' }[key] ?? key;
    board.querySelector(`[data-canvas-block="${last}"]`).after(note);
}
compactCanvas.addEventListener('change', () => placeCanvasNote(document.querySelector('[data-canvas-block][aria-pressed=true]').dataset.canvasBlock));

export function renderCanvasLens(key) {
    options('ai-canvas-mode', ['original','ai'], canvasMode, mode => {
        canvasMode = mode;
        renderCanvasLens(key);
    });
    const panel = byId('ai-canvas');
    panel.hidden = canvasMode !== 'ai';
    placeCanvasNote(key);
    for (const button of document.querySelectorAll('[data-canvas-block]')) {
        let tag = button.querySelector('small');
        if (!tag) {
            tag = document.createElement('small');
            tag.setAttribute('data-no-translate', '');
            button.append(tag);
        }
        tag.hidden = panel.hidden;
        tag.textContent = ai(button.dataset.canvasBlock);
    }
    if (panel.hidden) return;
    panel.innerHTML = `<h3>${text(canvasBlocks[key].title)} · ${copy(key)}</h3>
        <p>${copy(key + 'Change')}</p>${risk(key)}
        <div class="ai-related"><b>${text('Connected blocks')}</b>${canvasConnections[key].related.map(other =>
            `<button type="button" data-ai-related="${other}">${text(canvasBlocks[other].title)} ↗</button>`).join('')}</div>`;
    panel.onclick = event => {
        const other = event.target.closest('[data-ai-related]')?.dataset.aiRelated;
        if (!other) return;
        const target = document.querySelector(`[data-canvas-block="${other}"]`);
        target.click();
        target.focus();
    };
    renderKnowledge(panel, key);
}

// An illustrative division of work, not a change to model geometry or reporting lines.
const handoffs = { personal: [1,0], programmed: [2,1], professional: [2,2], project: [2,0], divisional: [2,1], community: [2,1] };
let formMode = 'original';
let viewedForm;
function formRoles(key) {
    if (!handoffs[key]) return [];
    const [support, authority] = handoffs[key];
    const exception = organizationModels[key].roles.indexOf(exceptionRole(key, delegated.has(profile)));
    return [['support', support], ['decision', authority], ['exception', exception]];
}
export function markFormRoles(key) {
    const roles = formMode === 'ai' ? formRoles(key) : [];
    for (const button of document.querySelectorAll('#detail-model-roles [data-role-index]')) {
        const labels = roles.filter(([, index]) => index === Number(button.dataset.roleIndex)).map(([label]) => label);
        button.toggleAttribute('data-ai-exception', labels.includes('exception'));
        if (labels.length) button.dataset.aiLabel = labels.map(ai).join(' · ');
        else delete button.dataset.aiLabel;
    }
}
export function renderFormLens(key) {
    viewedForm = key;
    options('ai-form-mode', ['original','ai'], formMode, mode => {
        formMode = mode;
        renderFormLens(key);
    });
    const panel = byId('ai-form');
    markFormRoles(key);
    panel.hidden = formMode !== 'ai';
    document.querySelector('.detail-visual-grid .force-relation').hidden = !panel.hidden;
    renderCapability(key, formMode === 'ai');
    if (panel.hidden) return;
    const flow = formRoles(key).map(([label, index]) => `<button type="button" data-ai-role="${index}" data-ai-duty="${label}">
        <span>${copy(label === 'decision' ? 'authority' : label)}</span><strong>${text(organizationModels[key].roles[index])} ↗</strong></button>`).join('');
    panel.innerHTML = `<h3>${copy('original')}</h3><p>${text(forms[key].coordination)}</p>
        <h3 class="ai-shift">${copy('hypothesis')}</h3><p>${copy(key)}</p>
        ${flow ? `<label class="ai-assumption"><input type="checkbox" id="ai-form-local" ${delegated.has(profile) ? 'checked' : ''}>${copy(profile)} · ${copy('local')}</label><small>${text('Shared across forms for this AI configuration. Does not change task assignments.')}</small>
            <div class="ai-handoff" aria-live="polite">${flow}</div>` : `<strong>${copy('contested')}</strong>`}
        ${risk(key)}<button type="button" class="studio-button quiet" id="ai-explore">${copy('explore')} →</button>`;
    panel.onclick = event => {
        const button = event.target.closest('button');
        if (!button) return;
        if (button.id === 'ai-explore') return exploreForce(key);
        const target = document.querySelector(`#detail-model-roles [data-role-index="${button.dataset.aiRole}"]`);
        if (target.getAttribute('aria-pressed') !== 'true') target.click();
        target.focus();
    };
    if (flow) byId('ai-form-local').onchange = setLocal;
}

let complement = 'programmed';
export function renderMix(key) {
    byId('ai-mix').querySelector('summary').textContent = `AI · ${ai('mix')}`;
    const body = byId('ai-mix-content');
    if (key === 'political') {
        body.innerHTML = `<p>${copy('mixBoundary')}</p>${risk(key)}`;
        return;
    }
    const choices = Object.keys(handoffs).filter(k => k !== key);
    if (!choices.includes(complement)) complement = 'professional';
    const diagram = k => structureSvg(forms[k].diagram, t(forms[k].name));
    body.innerHTML = `<div class="ai-mix-grid"><div><b>${copy('base')}</b><h3>${text(forms[key].name)}</h3>${diagram(key)}<p>${copy(key)}</p></div>
        <div><label for="ai-complement">${copy('complement')}</label><select id="ai-complement">${choices.map(k =>
            `<option value="${k}">${text(forms[k].name)}</option>`).join('')}</select><div id="ai-secondary" aria-live="polite"></div></div></div>
        <p class="ai-risk">${copy('mixRisk')}</p>`;
    const select = byId('ai-complement');
    select.value = complement;
    const update = () => {
        complement = select.value;
        byId('ai-secondary').innerHTML = diagram(complement) + `<p>${copy(complement)}</p>`;
    };
    select.onchange = update;
    update();
}

// Qualitative prompts only. These are never added to the user's sliders or scores.
const profiles = {
    individual: { proficiency: 'up', efficiency: 'up' },
    central: { efficiency: 'up', collaboration: 'up', conflict: 'up' },
    distributed: { proficiency: 'up', collaboration: 'up', conflict: 'up' },
    hybrid: { proficiency: 'up', collaboration: 'up', efficiency: 'up' }
};
const arrows = { up: '↑', down: '↓', depends: '↕' };
let profile = 'central';
let delegated = new Set(['distributed','hybrid']);
let pilot = createPilot();
let drill = null;
let forceTarget;

export function suspendLenses() {
    const resumeEvolution = suspendEvolution();
    const saved = { canvasMode, formMode, complement, profile, delegated, pilot };
    const sections = [...document.querySelectorAll('#ai-forces, #ai-mix, #ai-pilot, .ai-direction')].map(el => [el, el.open]);
    delegated = new Set(delegated);
    pilot = createPilot();
    renderGovernance();
    renderPilot();
    return () => {
        ({ canvasMode, formMode, complement, profile, delegated, pilot } = saved);
        resumeEvolution();
        renderGovernance();
        renderPilot();
        for (const [el, expanded] of sections) el.open = expanded && !(el.id === 'ai-pilot' && byId('ai-recovery').open);
    };
}

export function suspendDrill() {
    if (!drill) return null;
    const saved = drill;
    const expanded = byId('ai-recovery').open;
    invalidateRuleDrill(null);
    return () => {
        drill = saved;
        renderRecovery();
        byId('ai-recovery').open = expanded;
    };
}

function setLocal({ target }) {
    if (target.checked) delegated.add(profile);
    else delegated.delete(profile);
    byId('ai-local').checked = target.checked;
    renderDirections();
    if (target.id === 'ai-form-local') byId(target.id).focus({ preventScroll: true });
}

export function invalidateRuleDrill(task) {
    if (!drill || drill.status().task === task) return;
    drill = null;
    byId('ai-recovery').hidden = true;
    byId('ai-recovery').open = false;
    byId('ai-drill').replaceChildren();
}

function openTransitionSection(id) {
    const section = byId(id);
    section.open = true;
    openChapter('transitions', section.querySelector('summary'));
}

export function startRuleDrill(task) {
    if (task.mode !== 'auto') return;
    drill ??= createPilot(task);
    renderRecovery();
    openTransitionSection('ai-recovery');
}

function drillMarkup({ task, stage, blocker }) {
    const { form, matter, assignments } = task;
    const role = field => text(assignments[field] || 'Unassigned');
    const context = `<h3>${copy('actual')} · ${text(forms[form].name)} · ${text(matters[matter].name)}</h3>
        <p>${copy('exception')} · ${role('exception')}</p>`;
    const duties = { contain: ['pause','execute'], recheck: ['rules','review'], restart: ['resume','owner'] };
    const reason = { confirm: 'Confirm roles for this form', quality: 'Verification failed. Stop and recheck affected cases.',
        reviewer: 'Check that two different people handle and review the case.', independent: 'Require independent review' }[blocker] ?? rights[blocker];
    return context + `<p class="ai-risk">${copy('spread')}</p><ol class="ai-steps">${recoverySteps.map(key =>
        `<li aria-current="${key === stage ? 'step' : 'false'}"><b>${copy(key)}</b>${duties[key].map(field =>
            `<span>${text(rights[field])} · ${role(field)}</span>`).join('')}</li>`).join('')}</ol>
        ${blocker ? `<p class="ai-risk">${copy('blocked')} · ${text(reason)}</p>` : ''}`;
}

function checksMarkup({missing, task}) {
    return pilotChecks.map(key => `<label><input type="checkbox" value="${key}" ${missing.includes(key) ? '' : 'checked'}>${copy(!task && key === 'peer' ? 'verified' : key)}</label>`).join('');
}

function decisionsMarkup({decision, canTrial, task}) {
    const choices = task ? ['advisory','manual'] : ['advisory','manual','limited'];
    return `<div class="ai-actions">${choices.map(key =>
        `<button type="button" class="studio-button" data-choice="${key}" aria-pressed="${decision === key}" ${key === 'limited' && !canTrial ? 'disabled' : ''}>${copy(key)}</button>`).join('')}
        ${task ? `<button type="button" class="studio-button quiet" data-choice="drill">${copy('retry')}</button>` : ''}</div>
        <small>${copy('session')}</small>`;
}

function renderPilot() {
    const body = byId('ai-pilot-content');
    const state = pilot.status();
    body.innerHTML = `<p>${copy('pilotScope')}</p>${checksMarkup(state)}
        <div id="ai-verdict" role="status"></div>${decisionsMarkup(state)}`;
    function update() {
        const { decision, canTrial } = pilot.status();
        byId('ai-verdict').innerHTML = canTrial ? `<p class="ai-ready">${copy('trial')}</p>` : `<p class="ai-risk">${copy('hold')}</p>`;
        for (const button of body.querySelectorAll('[data-choice]')) {
            button.setAttribute('aria-pressed', String(button.dataset.choice === decision));
            button.disabled = button.dataset.choice === 'limited' && !canTrial;
        }
    }
    body.onchange = ({target}) => {
        pilot.check(target.value, target.checked);
        update();
    };
    body.onclick = event => {
        const choice = event.target.closest('[data-choice]')?.dataset.choice;
        if (!choice) return;
        pilot.choose(choice);
        update();
    };
    update();
}

function renderRecovery() {
    if (!drill) return;
    const section = byId('ai-recovery');
    section.hidden = false;
    section.querySelector('summary').textContent = ai('recoveryTitle');
    const body = byId('ai-drill');
    const state = drill.status();
    const { stage, blocker, canAdvance } = state;
    body.innerHTML = `${drillMarkup(state)}
        ${stage === 'restart' || stage === 'recovered' ? `<h3>${copy('restartChecks')}</h3>${checksMarkup(state)}` : ''}
        ${stage === 'recovered' ? `<p class="ai-ready">${copy('recovered')}</p>` :
            `<button type="button" class="studio-button primary" data-choice="${stage}" ${canAdvance ? '' : 'disabled'}>${copy(stage + 'Action')}</button>`}
        ${decisionsMarkup(state)}
        <button type="button" class="studio-button quiet" id="ai-return-task">← ${copy('backToTask')}</button>`;
    body.onchange = ({target}) => {
        drill.check(target.value, target.checked);
        renderRecovery();
        body.querySelector(`input[value="${target.value}"]`).focus({ preventScroll: true });
    };
    body.onclick = event => {
        const choice = event.target.closest('[data-choice]')?.dataset.choice;
        if (!choice) return;
        drill.choose(choice);
        renderRecovery();
        const message = body.querySelector('#ai-drill .ai-ready, #ai-drill .ai-steps + .ai-risk');
        if (message) message.tabIndex = -1;
        const next = body.querySelector('button[aria-pressed=true]') ?? message ?? body.querySelector('input:not(:checked)') ??
            body.querySelector('button.primary:enabled') ?? byId('ai-return-task');
        next.focus();
    };
    byId('ai-return-task').onclick = () => {
        const target = byId('task-' + blocker) ?? byId('task-drill');
        const details = target.closest('details');
        if (details) details.open = true;
        openChapter('bridge', target);
    };
}

function renderDirections() {
    const local = delegated.has(profile);
    renderPower(profile, local);
    const directions = { ...profiles[profile],
        consolidation: local ? (profile === 'central' ? 'depends' : 'down') : 'up',
        separation: local ? 'up' : 'down' };
    const pair = { individual: 'proficiency', central: 'efficiency', distributed: 'collaboration', hybrid: 'proficiency' };
    byId('ai-rule').innerHTML = `<div class="ai-related">${[pair[profile], 'consolidation', 'separation'].map(key =>
        `<button type="button" data-pressure="${key}">${text(forces[key].name)} ${arrows[directions[key]]}<span class="sr-only">${copy(directions[key])}</span></button>`).join('')}</div>${copy(local ? 'localRule' : 'centralRule')}`;
    byId('ai-rule').onclick = event => {
        const key = event.target.closest('button')?.dataset.pressure;
        if (key) exploreForce(forces[key].form);
    };
    for (const [key, force] of Object.entries(forces)) {
        const cell = document.querySelector(`[data-force-control="${key}"]`);
        let detail = cell.querySelector('.ai-direction');
        if (!detail) {
            detail = document.createElement('details');
            detail.className = 'ai-direction';
            detail.setAttribute('data-no-translate', '');
            cell.append(detail);
        }
        const direction = directions[key] ?? 'depends';
        detail.dataset.direction = direction;
        detail.innerHTML = `<summary><span aria-hidden="true">${arrows[direction]}</span> ${copy(direction)}<span class="sr-only"> · ${text(force.name)}</span></summary><p>${copy(key)}</p>`;
    }
    if (viewedForm) renderFormLens(viewedForm);
}

export function renderTransitionLenses() {
    renderEvolution();
    byId('ai-pilot').querySelector('summary').textContent = ai('pilot');
    renderPilot();
    renderRecovery();
}

export function setForceTarget(key) {
    forceTarget = key;
    const button = byId('ai-to-form');
    if (!button) return;
    button.hidden = !key;
    button.textContent = key ? `${t('View corresponding form: {name}').replace('{name}', t(forms[key].name))} →` : '';
}

export function renderGovernance() {
    byId('ai-forces').querySelector('summary').textContent = ai('configuration');
    options('ai-profiles', Object.keys(profiles), profile, choice => {
        profile = choice;
        renderGovernance();
    });
    byId('ai-tradeoff').innerHTML = `<p>${copy(profile + 'Effect')}</p>
        <label><input type="checkbox" id="ai-local" ${delegated.has(profile) ? 'checked' : ''}>${copy('local')}</label>
        <small>${text('Shared across forms for this AI configuration. Does not change task assignments.')}</small>
        <div id="ai-rule"></div><small>${copy('directions')}</small>
        <div id="ai-rule-power"></div>
        <button type="button" class="studio-button quiet" id="ai-to-form"></button>
        <button type="button" class="studio-button quiet" id="ai-to-pilot">${text('Change paths')} · ${copy('pilotLink')} →</button>`;
    byId('ai-local').onchange = setLocal;
    byId('ai-to-pilot').onclick = () => openTransitionSection('ai-pilot');
    setForceTarget(forceTarget);
    byId('ai-to-form').onclick = () => {
        if (!forceTarget) return;
        formMode = 'ai';
        document.dispatchEvent(new CustomEvent('atlas:inspect-form', { detail: forceTarget }));
        const target = byId('ai-form-local') ?? byId('ai-explore');
        target.focus({ preventScroll: true });
        target.scrollIntoView({ block: 'center', behavior: 'instant' });
    };
    renderDirections();
}

function exploreForce(form) {
    const key = Object.keys(forces).find(k => forces[k].form === form);
    byId('ai-forces').open = true;
    const detail = document.querySelector(`[data-force-control="${key}"] .ai-direction`);
    detail.open = true;
    openChapter('forces', detail.querySelector('summary'));
}
