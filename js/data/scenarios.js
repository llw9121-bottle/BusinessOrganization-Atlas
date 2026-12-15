import { bridgeGroups } from './bridge.js';
import { matchBridge } from './bridge-match.js';
import { activeRights, createDraft, matters, rights } from './organization-impact.js';
import { organizationModels } from './organization-models.js';
import { examples } from './canvas-math.js';
import { cashTiming, experiment, experiments, initialAssumptions } from './canvas-experiments.js';

const groups = Object.keys(bridgeGroups);
const maxHashLength = 1536;

// Never hydrate calculated results, storage metadata or arbitrary fields from a URL.
function snapshot(selection, view) {
    if (!['primary', 'adjacent'].includes(view)) return null;
    const choices = {};
    for (const group of groups) {
        const value = selection?.[group];
        if (typeof value !== 'string' || !Object.hasOwn(bridgeGroups[group].options, value)) return null;
        choices[group] = value;
    }
    return { selection: choices, view };
}

// Only inputs are persisted. Recompute results and risks on restore.
function readCalculation(data) {
    const key = data?.key;
    if (typeof key !== 'string' || !Object.hasOwn(examples, key)) return null;
    const values = { ...examples[key].values, ...initialAssumptions(key) };
    for (const field of Object.keys(values)) {
        const input = data.values?.[field];
        if (field === 'prepaid') {
            if (typeof input !== 'boolean') return null;
        } else if (!Number.isFinite(input) || Number(input.toFixed(2)) !== input) return null;
        values[field] = input;
    }
    if (!cashTiming(values) || (experiments[key] && !experiment(key, values))) return null;
    return { key, values };
}

function readTask(data, forms) {
    if (!data || !forms.includes(data.form) || typeof data.matter !== 'string' || !Object.hasOwn(matters, data.matter)
        || !['manual', 'draft', 'confirm', 'auto'].includes(data.mode)
        || !['unknown', 'same', 'other'].includes(data.reviewer) || !['unknown', 'failed'].includes(data.quality)
        || !['pending', 'escalated', 'independent'].every(key => typeof data[key] === 'boolean')) return null;
    const { form, mode, matter, pending, escalated, independent, reviewer, quality } = data;
    const assignments = {};
    for (const key of Object.keys(rights)) {
        const role = data.assignments?.[key];
        if (role !== '' && !organizationModels[form].roles.includes(role)) return null;
        assignments[key] = role;
    }
    return { form, mode, matter, pending, escalated, independent, reviewer, quality, assignments };
}

// Version 1 uses scoped role indices (-1 means unassigned). Never send inactive
// fields, other drafts, the baseline, archive names or translated descriptions.
function shareTask(task) {
    const { form, mode, matter, escalated, independent, assignments } = task;
    const roles = organizationModels[form].roles;
    const duties = Object.fromEntries(activeRights(mode).map(key => [key, roles.indexOf(assignments[key])]));
    const data = { v: 1, form, mode, matter, escalated, independent, duties };
    if (independent && assignments.execute && assignments.execute === assignments.review && task.reviewer !== 'unknown') data.reviewer = task.reviewer;
    if (mode !== 'manual' && task.quality === 'failed') data.quality = 'failed';
    return data;
}

function readSharedTask(data, form) {
    if (data?.v !== 1 || data.form !== form || !data.duties) return null;
    const draft = createDraft(form, data.mode, data.matter);
    const roles = organizationModels[form].roles;
    for (const key of activeRights(data.mode)) {
        const index = data.duties[key];
        if (!Number.isInteger(index) || index < -1 || index >= roles.length) return null;
        draft.assignments[key] = roles[index] ?? '';
    }
    const task = readTask({ ...draft, ...data, assignments: draft.assignments }, [form]);
    if (!task || task.pending) return null;
    const canonical = shareTask(task);
    if (Object.keys(data).length !== Object.keys(canonical).length || Object.keys(data.duties).length !== Object.keys(canonical.duties).length
        || Object.keys(canonical).some(key => key !== 'duties' && data[key] !== canonical[key])) return null;
    return task;
}

export function scenarioLink(base, scenario, includeCalculation = false, includeDelegation = false) {
    const { selection, view } = snapshot(scenario.selection, scenario.view);
    const url = new URL(base);
    url.search = '';
    const params = new URLSearchParams({ ...selection, view });
    const calculation = includeCalculation && readCalculation(scenario.calculation);
    if (calculation) {
        // The previous payment term is a local draft when prepayment is selected.
        if (calculation.values.prepaid) calculation.values.days = 0;
        params.set('calc', JSON.stringify(calculation));
    }
    if (includeDelegation) {
        const task = readTask(scenario.delegation?.current, [matchBridge(selection)[view]]);
        if (!task || task.pending) throw new TypeError('Unconfirmed delegation');
        params.set('task', JSON.stringify(shareTask(task)));
    }
    url.hash = `bridge?${params}`;
    if (url.hash.length > maxHashLength) throw new RangeError('Scenario link too long');
    return url.href;
}

export function parseScenario(hash) {
    if (!hash.startsWith('#bridge?') || hash.length > maxHashLength) return null;
    const params = new URLSearchParams(hash.slice('#bridge?'.length));
    if ([...params].length !== groups.length + 1 + Number(params.has('calc')) + Number(params.has('task'))) return null;
    const scenario = snapshot(Object.fromEntries(params), params.get('view'));
    if (!scenario) return null;
    try {
        if (params.has('calc')) {
            scenario.calculation = readCalculation(JSON.parse(params.get('calc')));
            if (!scenario.calculation) return null;
        }
        if (params.has('task')) {
            const current = readSharedTask(JSON.parse(params.get('task')), matchBridge(scenario.selection)[scenario.view]);
            if (!current) return null;
            scenario.delegation = { current };
        }
        return scenario;
    } catch { return null; }
}

export function readArchive(json) {
    let records;
    try { records = JSON.parse(json); } catch { return []; }
    if (!Array.isArray(records)) return [];
    const valid = [];
    for (const record of records) {
        if (typeof record?.name !== 'string' || !record.name.trim() || record.name.length > 80) continue;
        const scenario = snapshot(record.selection, record.view);
        if (!scenario) continue;
        const calculation = readCalculation(record.calculation);
        if (calculation) scenario.calculation = calculation;
        if (record.delegation) {
            const match = matchBridge(scenario.selection);
            const current = readTask(record.delegation.current, [match[scenario.view]]);
            const baseline = readTask(record.delegation.baseline, [match.primary, match.adjacent]);
            if (current) scenario.delegation = baseline ? { current, baseline } : { current };
        }
        valid.push({ ...scenario, name: record.name });
    }
    return valid;
}
