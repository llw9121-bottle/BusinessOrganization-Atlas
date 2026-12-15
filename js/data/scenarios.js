import { bridgeGroups } from './bridge.js';
import { examples } from './canvas-math.js';
import { cashTiming, experiment, experiments, initialAssumptions } from './canvas-experiments.js';

const groups = Object.keys(bridgeGroups);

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

// Rebuild just the known inputs. Results and role assignments are always recalculated.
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

export function scenarioLink(base, scenario, includeCalculation = false) {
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
    url.hash = `bridge?${params}`;
    return url.href;
}

export function parseScenario(hash) {
    if (!hash.startsWith('#bridge?') || hash.length > 1536) return null;
    const params = new URLSearchParams(hash.slice('#bridge?'.length));
    if ([...params].length !== groups.length + 1 + Number(params.has('calc'))) return null;
    const scenario = snapshot(Object.fromEntries(params), params.get('view'));
    if (!scenario || !params.has('calc')) return scenario;
    try {
        const calculation = readCalculation(JSON.parse(params.get('calc')));
        return calculation ? { ...scenario, calculation } : null;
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
        valid.push({ ...scenario, name: record.name });
    }
    return valid;
}
