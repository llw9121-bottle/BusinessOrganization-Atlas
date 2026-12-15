// Illustrative monthly assumptions only. No result is an input to Bridge scoring.
export const questions = {
    segments: 'How many customers would cover the costs?',
    value: 'What if customers paid a little less?',
    relationships: 'What if each customer needed more support?',
    channels: 'How much can we spend on each sale?',
    resources: 'Can we afford a bigger team?',
    activities: 'What if delivery cost less?',
    partners: 'How do costs change if we work with partners?',
    revenue: 'Will the way we charge cover our costs?',
    cost: 'How much business do we need to break even?'
};

export const patternExamples = {
    unbundled: 'separate', long_tail: 'catalog', multi_sided: 'platform',
    free: 'free_subsidy', open: 'licensing'
};

const orders = ['Orders per month', 'Price per order', 'Cost per order'];
const customers = ['Paying customers', 'Monthly fee', 'Monthly cost per customer'];
export const unitIncomeLabels = {
    free_subsidy: 'Average monthly revenue per user',
    platform: 'Platform revenue per order',
    licensing: 'Our revenue per license',
    outcome_sharing: 'Expected revenue per project'
};

function example(title, fields, quantity, price, cost, fixed, rate, days = 0) {
    const values = { quantity, price, cost, fixed, days };
    if (rate !== undefined) values.rate = rate;
    return { title, fields, values };
}

export const examples = {
    transaction: example('One-time transaction', orders, 1000, 100, 60, 30000),
    networked: example('Outsourced / networked', orders, 1000, 100, 60, 20000),
    owned: example('Fully owned', orders, 1000, 100, 40, 40000),
    mixed: example('Mixed', orders, 1000, 100, 50, 28000),
    open: example('Open ecosystem', orders, 1000, 100, 65, 18000),
    recurring: example('Recurring service', customers, 500, 100, 20, 30000),
    free_subsidy: example('FREE / cross-subsidy', ['All users', 'Monthly fee per paying user', 'Monthly cost per user', 'Paying share (%)'], 100000, 100, 3, 150000, 5),
    outcome_sharing: example('Outcome and risk sharing', ['Projects per month', 'Fee on success', 'Cost per attempt', 'Success rate (%)'], 10, 80000, 40000, 150000, 80, 90),
    membership_mission: example('Member dues', ['Members', 'Monthly dues', 'Monthly cost per member'], 500, 50, 20, 10000),
    separate: example('Unbundled businesses', customers, 500, 100, 20, 25000),
    catalog: example('Long Tail', ['Titles on sale', 'Monthly sales per title', 'Monthly cost per title'], 5000, 30, 20, 40000),
    platform: example('Multi-sided platform', ['Orders per month', 'Order value', 'Cost incl. subsidy per order', 'Commission (%)'], 100000, 100, 3, 150000, 5),
    licensing: example('Open model', ['Licenses per month', 'License price', 'Cost per license', 'Our share (%)'], 50, 5000, 500, 100000, 60),
    ads: example('Ad-supported service', ['Monthly visits (thousands)', 'Ad revenue per 1,000 visits', 'Cost per 1,000 visits'], 10000, 8, 3, 40000)
};

export const limits = { quantity: 100000000, price: 10000000, cost: 10000000, fixed: 100000000000, rate: 100, days: 3650 };

// Keep unit prices in cents and percentages in hundredths to avoid an extra
// sale at exact break-even (for example 60.10 - 60.00).
export function calculate({ quantity, price, cost, fixed, rate = 100, days = 0 }) {
    if (!Number.isInteger(quantity) || !Number.isInteger(days)) return null;
    for (const [key, value] of Object.entries({ quantity, price, cost, fixed, rate, days })) {
        if (!Number.isFinite(value) || value < 0 || value > limits[key]) return null;
    }
    const unitIncome = Math.round(price * 100) * Math.round(rate * 100);
    const margin = unitIncome - Math.round(cost * 100) * 10000;
    const overhead = Math.round(fixed * 100) * 10000;
    const income = unitIncome * quantity / 1e6;
    return {
        income,
        unitIncome: unitIncome / 1e6,
        unitContribution: margin / 1e6,
        variableCosts: cost * quantity,
        expenses: cost * quantity + fixed,
        balance: (margin * quantity - overhead) / 1e6,
        breakEven: margin > 0 ? Math.ceil(overhead / margin) : margin === 0 && !fixed ? 0 : null,
        minRate: quantity && price ? (cost * quantity + fixed) * 100 / (price * quantity) : null,
        receivable: income * 12 * days / 365
    };
}

export function compareEdit(before, after) {
    const previous = calculate(before);
    const current = calculate(after);
    if (!previous || !current) return null;
    const balanceChange = current.balance - previous.balance;
    // Round up to a whole order/customer. Keep the same precision as calculate().
    const margin = Math.round(current.unitContribution * 1e6);
    const required = Math.round(previous.balance * 1e6) + Math.round(after.fixed * 1e6);
    const target = balanceChange < 0 && margin > 0 ? Math.ceil(required / margin) : null;
    return {
        balanceChange,
        unitChange: current.unitContribution - previous.unitContribution,
        receivableChange: current.receivable - previous.receivable,
        target: Number.isSafeInteger(target) ? target : null
    };
}

export function crossover(a, b) {
    if (!calculate(a) || !calculate(b) || a.cost === b.cost) return null;
    const volume = (b.fixed - a.fixed) / (a.cost - b.cost);
    return volume > 0 ? volume : null;
}
