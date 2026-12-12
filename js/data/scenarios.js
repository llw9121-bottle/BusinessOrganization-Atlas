import { bridgeGroups } from './bridge.js';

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

export function scenarioLink(base, scenario) {
    const { selection, view } = snapshot(scenario.selection, scenario.view);
    const url = new URL(base);
    url.search = '';
    url.hash = `bridge?${new URLSearchParams({ ...selection, view })}`;
    return url.href;
}

export function parseScenario(hash) {
    if (!hash.startsWith('#bridge?') || hash.length > 512) return null;
    const params = new URLSearchParams(hash.slice('#bridge?'.length));
    if ([...params].length !== groups.length + 1) return null;
    return snapshot(Object.fromEntries(params), params.get('view'));
}

export function readArchive(json) {
    let records;
    try { records = JSON.parse(json); } catch { return []; }
    if (!Array.isArray(records)) return [];
    const valid = [];
    for (const record of records) {
        if (typeof record?.name !== 'string' || !record.name.trim() || record.name.length > 80) continue;
        const scenario = snapshot(record.selection, record.view);
        if (scenario) valid.push({ ...scenario, name: record.name });
    }
    return valid;
}
