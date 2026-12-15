import { arrangements, contexts, caseContexts, canvasContexts, compareStructure, custody, policies, stresses } from '../data/ai-evolution.js';
import { bridgePresets } from '../data/bridge.js';
import { canvasBlocks } from '../data/canvas-blocks.js';
import { forms } from '../data/forms.js';
import { organizationModels } from '../data/organization-models.js';
import { createDraft, rights } from '../data/organization-impact.js';
import { evolutionCopy } from '../i18n/ai-evolution.js';
import { ai } from '../i18n/ai-lenses.js';
import { t, getLanguage } from '../i18n/i18n.js';
import { escapeHtml } from '../core/html.js';
import { openChapter } from './navigation.js';

const byId = id => document.getElementById(id);
const copy = key => escapeHtml(evolutionCopy[key][['en','zh','ja','ko','es','fr'].indexOf(getLanguage())]);
const text = key => escapeHtml(t(key));
let state = {
    study: { form: 'professional', context: 'review', arrangement: 'joint', policy: 'retain', outage: false },
    capability: {}, custody: {}, sharedRules: {}
};
let source = null;

function menu(id, label, keys, value, name = copy) {
    return `<label class="evo-field" for="${id}">${label}<select id="${id}">${keys.map(key =>
        `<option value="${key}" ${key === value ? 'selected' : ''}>${name(key)}</option>`).join('')}</select></label>`;
}

function check(id, label, value) {
    return `<label><input id="${id}" type="checkbox" ${value ? 'checked' : ''}>${label}</label>`;
}

function segmented(id, keys, value, title) {
    return `<div class="ai-options" role="group" id="${id}" aria-label="${title}">${keys.map(key =>
        `<button type="button" data-option="${key}" aria-pressed="${value === key}">${copy(key)}</button>`).join('')}</div>`;
}

function bindSegments(id, change) {
    const group = byId(id);
    group.onclick = event => {
        const button = event.target.closest('[data-option]');
        if (!button) return;
        for (const item of group.children) item.setAttribute('aria-pressed', String(item === button));
        change(button.dataset.option);
    };
}

export function renderPower(profile, local) {
    const panel = byId('ai-rule-power');
    panel.innerHTML = `<h3>${copy('power')}</h3>${check('ai-shared-rule', copy('sharedRule'), state.sharedRules[profile])}<p></p>`;
    function update() {
        const ownership = state.sharedRules[profile] ? 'joint' : 'sole';
        panel.querySelector('p').innerHTML = copy(ownership + (local ? 'Local' : 'Central'));
    }
    byId('ai-shared-rule').onchange = ({target}) => {
        state.sharedRules[profile] = target.checked;
        update();
    };
    update();
}

export function renderCapability(form, visible) {
    const section = byId('ai-capability');
    section.hidden = !visible || form === 'political';
    if (section.hidden) return;
    const model = state.capability[form] ??= { stress: 'novice', guards: {} };
    section.querySelector('summary').innerHTML = copy('capability');
    const body = section.querySelector('.evolution-body');
    body.innerHTML = `${segmented('ai-stress', stresses, model.stress, copy('capability'))}<div id="ai-capability-result" aria-live="polite"></div>`;
    function update(key) {
        model.stress = key;
        const { execute, review, rules } = createDraft(form).assignments;
        const role = { novice: execute, departure: review, obsolete: rules }[key];
        const result = byId('ai-capability-result');
        result.innerHTML = `<p class="ai-risk"><b>${text(role)}</b> · ${copy(key + 'Gap')}</p>
            ${check('ai-guard', copy(key + 'Guard'), model.guards[key])}
            <p class="evo-test" ${model.guards[key] ? '' : 'hidden'}>${copy(key + 'Test')}</p>`;
        byId('ai-guard').onchange = ({target}) => {
            model.guards[key] = target.checked;
            result.querySelector('.evo-test').hidden = !target.checked;
        };
    }
    bindSegments('ai-stress', update);
    update(model.stress);
    appendEntry(body, 'forms', form, 'review', form);
}

export function renderKnowledge(panel, key) {
    if (['resources', 'partners', 'activities'].includes(key)) {
        const selected = state.custody[key] ?? (key === 'partners' ? 'provider' : 'expert');
        panel.insertAdjacentHTML('beforeend', `<h3 class="evo-heading">${copy('custody')}</h3>
            ${segmented('ai-custody', custody, selected, copy('custody'))}<p id="ai-trace">${copy(selected + 'Trace')}</p>`);
        bindSegments('ai-custody', value => {
            state.custody[key] = value;
            byId('ai-trace').innerHTML = copy(value + 'Trace');
        });
    }
    appendEntry(panel, 'canvas', key, canvasContexts[key]);
}

// Cross-chapter questions open a temporary comparison, not a new Bridge scenario.
function appendEntry(host, view, key, context, form) {
    const trigger = document.createElement('button');
    trigger.type = 'button';
    trigger.className = view === 'cases' ? 'case-bridge-action' : 'studio-button quiet';
    trigger.dataset.evolutionFrom = view;
    trigger.dataset.noTranslate = '';
    trigger.innerHTML = `${copy('compare')} · ${copy(context)} →`;
    trigger.onclick = () => {
        source = { trigger, view, key, study: { ...state.study, context, form: form ?? state.study.form } };
        renderEvolution();
        byId('ai-evolution').open = true;
        openChapter('transitions', byId('ai-evolution').querySelector('summary'));
    };
    host.append(trigger);
}

export function initCaseComparisons() {
    for (const button of document.querySelectorAll('[data-case-bridge]')) {
        const key = button.dataset.caseBridge;
        appendEntry(button.parentElement, 'cases', key, caseContexts[key], bridgePresets[key].primary);
    }
    document.addEventListener('atlas:view-change', ({detail}) => {
        if (source && detail !== 'transitions') {
            source = null;
            renderEvolution();
        }
    });
}

function table(study, result) {
    const row = (label, before, after) => `<tr><th scope="row">${label}</th><td>${before}</td><td>${before === after ? after : `<strong>${after}</strong>`}</td></tr>`;
    const {execute, decision, release, review, pause, veto} = result;
    const action = study.arrangement === 'autonomy' ? 'upFront' : 'perCase';
    return `<table class="evo-table"><thead><tr><th scope="col">${text(forms[study.form].name)}</th>
        <th scope="col">${copy('traditional')}</th><th scope="col">${copy(study.arrangement)}</th></tr></thead><tbody>
        ${row(copy('work'), `${text(execute)} · ${copy('humanWork')}`, copy(result.process))}
        ${row(copy('signoff'), `${text(decision)} · ${copy('perCase')}`, `${text(release)} · ${copy(action)}`)}
        ${row(text(rights.pause), text(decision), text(pause))}
        ${row(text(rights.exception), text(decision), text(veto))}
        ${row(text(rights.review), text(review), text(review))}
        ${row(text(rights.owner), text(result.owner), text(result.owner))}
        </tbody></table>`;
}

function entryTitle() {
    if (source.view === 'canvas') return text(canvasBlocks[source.key].title);
    if (source.view === 'forms') return text(forms[source.key].name);
    return escapeHtml(source.trigger.closest('.case-entry').querySelector('.case-marker strong').textContent);
}

export function renderEvolution() {
    for (const trigger of document.querySelectorAll('[data-evolution-from=cases]')) {
        const key = trigger.parentElement.querySelector('[data-case-bridge]').dataset.caseBridge;
        trigger.innerHTML = `${copy('compare')} · ${copy(caseContexts[key])} →`;
    }
    const section = byId('ai-evolution');
    const body = section.querySelector('.evolution-body');
    const study = source?.study ?? state.study;
    section.querySelector('summary').innerHTML = copy('evolution');
    body.innerHTML = `${source ? `<div class="evo-source"><b>${copy('example')} · ${entryTitle()}</b><button type="button" class="studio-button quiet" id="evo-back">← ${copy('returnSource')}</button></div>` : ''}
        <small>${copy('scope')}</small><div class="evo-controls">
        ${menu('evo-form', text('Organizational form'), Object.keys(organizationModels), study.form, key => text(forms[key].name))}
        ${menu('evo-context', copy('task'), contexts, study.context)}</div>
        <h3 id="evo-question"></h3>
        <div class="evo-axis"><b>${copy('compare')}</b>${segmented('evo-mode', arrangements, study.arrangement, copy('compare'))}</div>
        <div class="evo-axis"><b>${copy('policy')}</b>${segmented('evo-policy', policies, study.policy, copy('policy'))}</div>
        <div id="evo-result" aria-live="polite"></div>
        ${check('evo-outage', copy('outage'), study.outage)}<div id="evo-disruption" aria-live="polite"></div>`;
    function update() {
        const result = compareStructure(study);
        byId('evo-question').innerHTML = copy(result.question);
        byId('evo-result').innerHTML = `${table(study, result)}<div class="evo-reading"><div><h3>${copy('structure')}</h3>
            <p>${copy(result.change)}</p><p>${copy(study.policy + 'Trade')}</p></div><div><h3>${escapeHtml(ai('tension'))}</h3><p>${copy(result.risk)}</p><p>${escapeHtml(ai(study.form + 'Risk'))}</p></div></div>`;
        byId('evo-disruption').innerHTML = result.disruption ? `<p class="ai-risk"><b>${text('Take over')} · ${text(result.execute)}</b> ${copy(result.disruption)}</p>` : '';
    }
    bindSegments('evo-mode', mode => { study.arrangement = mode; update(); });
    bindSegments('evo-policy', policy => { study.policy = policy; update(); });
    body.onchange = ({target}) => {
        study[target.id.slice(4)] = target.type === 'checkbox' ? target.checked : target.value;
        update();
    };
    if (source) byId('evo-back').onclick = () => {
        const { view, trigger } = source;
        openChapter(view, trigger.isConnected ? trigger : document.querySelector(`[data-evolution-from="${view}"]`));
    };
    update();
}

export function suspendEvolution() {
    const saved = state;
    const sections = ['ai-capability', 'ai-evolution'].map(id => [byId(id), byId(id).open]);
    state = structuredClone(state);
    renderEvolution();
    return () => {
        state = saved;
        source = null;
        for (const [el, open] of sections) el.open = open;
        renderEvolution();
    };
}
