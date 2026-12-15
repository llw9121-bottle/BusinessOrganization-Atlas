import { calculate, limits } from './canvas-math.js';

export const experiments = {
    separate: {
        question: 'Would separate teams cost less?',
        fields: { shared: ['Shared costs already included', 5000], standalone: ['Replacement cost per month', 8000] }
    },
    catalog: {
        question: 'Do niche titles cover their own costs?',
        fields: { topCount: ['Bestselling titles', 1000], topShare: ['Their share of sales (%)', 60] }
    },
    platform: {
        question: 'How much more can we subsidize each order?',
        fields: { subsidy: ['Extra subsidy per order', 0.5] }
    },
    free_subsidy: {
        question: 'How many free users can one payer support?',
        fields: {}
    },
    licensing: {
        question: 'Develop in-house or share license revenue?',
        fields: { research: ['Extra monthly R&D for full rights', 100000] }
    }
};

export function initialAssumptions(key) {
    const fields = Object.entries(experiments[key]?.fields ?? {});
    return { delivery: key === 'outcome_sharing' ? 30 : 0, payment: 0, prepaid: false,
        ...Object.fromEntries(fields.map(([name, [, value]]) => [name, value])) };
}

export function experiment(key, values) {
    const base = calculate(values);
    if (!base || !experiments[key]) return null;
    for (const field of Object.keys(experiments[key].fields)) {
        const value = values[field];
        if (!Number.isFinite(value) || value < 0 || value > limits.fixed) return null;
    }
    const { quantity, price, cost, fixed, rate, shared, standalone, topCount, topShare, subsidy, research } = values;
    switch (key) {
        case 'separate':
            if (shared > fixed) return null;
            return { alternative: base.balance + shared - standalone, difference: shared - standalone };
        case 'catalog': {
            if (!Number.isInteger(topCount) || topCount > quantity || topShare > 100 ||
                (quantity && ((!topCount && topShare) || (topCount === quantity && topShare !== 100)))) return null;
            const head = base.income * topShare / 100 - topCount * cost;
            return { head, tail: base.income - base.variableCosts - head };
        }
        case 'platform':
            return { alternative: base.balance - subsidy * quantity,
                limit: quantity && base.balance >= 0 ? Math.floor(Math.round(base.balance * 1e6) / (quantity * 10000)) / 100 : null };
        case 'free_subsidy': {
            const payers = quantity * rate / 100;
            const available = base.income - fixed - payers * cost;
            return { actual: payers ? (quantity - payers) / payers : null,
                capacity: payers && cost ? Math.max(0, available / (payers * cost)) : null,
                deficit: available < 0 };
        }
        case 'licensing': {
            const retained = Math.round(price * 100) * (10000 - Math.round(rate * 100));
            return { shared: base.balance, alternative: price * quantity - base.expenses - research,
                threshold: retained ? Math.ceil(Math.round(research * 1e6) / retained) : null };
        }
    }
}

// Day zero is the start of work. All variable costs are paid together, and
// the entire price is collected either at the start or after delivery.
export function cashTiming(values) {
    const base = calculate(values);
    const { delivery, payment, prepaid, days } = values;
    if (!base || ![delivery, payment].every(n => Number.isInteger(n) && n >= 0 && n <= limits.days)) return null;
    const receipt = prepaid ? 0 : delivery + days;
    const gap = receipt - payment;
    return { receipt, gap, outstanding: prepaid ? 0 : base.receivable, shortfall: base.income < base.variableCosts,
        advance: !base.income && base.variableCosts ? null : base.variableCosts * 12 * Math.max(0, gap) / 365 };
}
