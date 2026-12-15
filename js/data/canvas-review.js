import { calculate, examples } from './canvas-math.js';
import { cashTiming, experiment, experiments } from './canvas-experiments.js';

// Suggested lead and counterpart for a review, not new reporting lines.
export const reviewRoles = {
    personal: [0, 1], programmed: [1, 2], project: [1, 2],
    professional: [2, 1], divisional: [1, 2], community: [1, 2]
};

export function followUp({ key, values }) {
    const base = calculate(values);
    const test = experiment(key, values);
    const timing = cashTiming(values);
    if (key === 'platform' && test.limit !== null && values.subsidy > test.limit) {
        return { label: 'Extra per order before a loss', value: test.limit,
            action: 'The extra subsidy exceeds the limit. Agree who can approve exceptions and track spending per order.' };
    }
    if (base.balance < 0) {
        const action = key === 'free_subsidy' ? 'Review the paying share and agree which services stay free.' :
            base.unitContribution <= 0 ? 'Check the price and delivery cost before taking more work.' :
            'Check demand before committing to more fixed costs.';
        return { label: 'Monthly balance', value: base.balance, action };
    }
    if (timing.advance > 0) {
        return { label: 'Estimated cost advance', value: timing.advance,
            action: 'Agree on delivery and payment dates. Name someone to follow up on late payments.' };
    }
    if (key === 'platform' && test.limit !== null) {
        return { label: 'Extra per order before a loss', value: test.limit,
            action: 'Set a subsidy cap and check spending against orders each week.' };
    }
    if (key === 'catalog') return { label: 'Niche contribution', value: test.tail,
        action: 'Review niche titles together before adding or dropping products.' };
    if (key === 'separate') return { label: 'Change after splitting', value: test.difference,
        action: 'Agree which services stay shared and who pays for each.' };
    if (key === 'licensing') return { label: 'Licenses to cover extra R&D', value: test.threshold, count: true,
        action: test.threshold === null ? 'Full rights add no income per license.' : 'Check expected license sales before approving development.' };
    if (key === 'free_subsidy' && test.actual !== null) return { label: 'Free users per payer', value: test.actual, count: true,
        action: 'Review the paying share and agree which services stay free.' };
    return { label: 'Monthly balance', value: base.balance,
        action: 'Agree who can change prices and who checks delivery costs.' };
}

// Only compare like examples, including the shared order model for partner choices.
export function compareCalculations(a, b) {
    if (!a || !b) return null;
    if (a.key !== b.key && ![a, b].every(s => examples[s.key].fields === examples.transaction.fields)) {
        return { comparable: false };
    }
    const before = calculate(a.values), after = calculate(b.values);
    const first = cashTiming(a.values), last = cashTiming(b.values);
    const trialA = experiment(a.key, a.values), trialB = experiment(b.key, b.values);
    const metric = b.key === 'catalog' ? 'tail' : 'alternative';
    const labels = { separate: 'Balance after splitting', licensing: 'Balance with full rights',
        platform: 'Balance with extra subsidy', catalog: 'Niche contribution' };
    const fields = ['quantity', 'price', 'cost', 'rate'];
    const inputs = { ...Object.fromEntries(examples[b.key].fields.map((label, i) => [fields[i], label])),
        fixed: 'Monthly fixed costs', delivery: 'Days from start to delivery', payment: 'Days from start to paying costs',
        days: 'Days to get paid', prepaid: 'Customer pays in full at the start' };
    for (const [name, [label]] of Object.entries(experiments[b.key]?.fields ?? {})) inputs[name] = label;
    const changed = Object.keys(inputs).filter(k => a.values[k] !== b.values[k] && !(k === 'days' && a.values.prepaid && b.values.prepaid));
    return {
        comparable: true, changed: changed.map(key => ({ key, label: inputs[key], from: a.values[key], to: b.values[key] })),
        income: after.income - before.income, expenses: after.expenses - before.expenses,
        balance: after.balance - before.balance,
        alternative: labels[b.key] ? { label: labels[b.key], from: trialA[metric], to: trialB[metric] } : null,
        advance: first.advance === null || last.advance === null ? null : last.advance - first.advance,
        outstanding: last.outstanding - first.outstanding
    };
}
