import { bridgeGroups, bridgePresets } from './bridge.js';

const order = ['personal', 'programmed', 'professional', 'project', 'divisional', 'community'];
const groups = Object.keys(bridgeGroups);

// A saved delegation must belong to the same form the live view would render.
export function matchBridge(selection) {
    const presetKey = Object.keys(bridgePresets).find(key =>
        groups.every(group => selection[group] === bridgePresets[key].selection[group])) ?? null;
    const preset = bridgePresets[presetKey];
    const ranked = order.map(formKey => ({ formKey, value: groups.reduce((sum, group) =>
        sum + (bridgeGroups[group].options[selection[group]].supports?.[formKey] ?? 0), 0) }))
        .sort((a, b) => b.value - a.value).slice(0, 3);
    return { presetKey, ranked, primary: preset?.primary ?? ranked[0].formKey,
        adjacent: preset?.adjacent ?? ranked[1].formKey, spread: ranked[0].value - ranked[1].value };
}
