import { calculate, examples, limits, questions, crossover, compareEdit, unitIncomeLabels } from '../data/canvas-math.js';
import { canvasCharts } from './canvas-charts.js';
import { initialAssumptions, cashTiming, experiments } from '../data/canvas-experiments.js';
import { configureExperiment, updateExperiment, renderTiming } from './canvas-experiments.js';
import { getLanguage, labelSeparator, t } from '../i18n/i18n.js';

const byId = id => document.getElementById(id);
const panel = byId('canvas-calc');
const fields = byId('calc-fields');
const days = byId('calc-days');
const trial = byId('canvas-apply').parentElement;
const inspector = trial.parentElement;
let drafts = new Map();
const labels = ['quantity', 'price', 'cost', 'rate'];
const partnerKeys = ['owned', 'networked', 'mixed', 'open'];
const contributionLabels = {
    recurring: 'Left per paying customer', separate: 'Left per paying customer',
    free_subsidy: 'Left per user on average', outcome_sharing: 'Expected per project',
    membership_mission: 'Left per member', catalog: 'Left per title',
    licensing: 'Left per license', ads: 'Left per 1,000 visits'
};
let lastEdit = null;
let active = 'transaction';
let block = 'value';

export function suspendCalculation() {
    const saved = { drafts, active, lastEdit };
    drafts = structuredClone(drafts);
    lastEdit = null;
    return () => { ({ drafts, active, lastEdit } = saved); };
}

function draft(key) {
    if (!drafts.has(key)) drafts.set(key, { ...examples[key].values, ...initialAssumptions(key) });
    return drafts.get(key);
}

const number = value => value.toLocaleString(getLanguage(), { maximumFractionDigits: 2 });
const amount = value => `¥${number(value)}`;
const unitAmount = value => `¥${value.toLocaleString(getLanguage(), { maximumFractionDigits: 6 })}`;
const pair = (label, value) => `${t(label)}${labelSeparator()}${value}`;
const balanceLabel = key => ['separate', 'platform', 'licensing'].includes(key) ? 'Current monthly balance' : 'Monthly balance';

// Keep the learning terms in the Canvas, not in the compact scenario summary.
function caption(label, term, value) {
    const span = document.createElement('span');
    span.textContent = t(label);
    if (term) {
        const hint = document.createElement('small');
        hint.className = 'calc-term';
        hint.textContent = ['zh', 'ja'].includes(getLanguage()) ? `（${t(term)}）` : ` (${t(term)})`;
        span.append(hint);
    }
    if (value !== undefined) span.append(labelSeparator(), value);
    return span;
}

export function calculationLines({ key, values }) {
    const result = calculate(values);
    const timing = cashTiming(values);
    return [t(examples[key].title), pair(balanceLabel(key), amount(result.balance)),
        pair('Awaiting payment', amount(timing.outstanding)),
        timing.advance === null ? t('No revenue to recover costs.') : pair('Estimated cost advance', amount(timing.advance))];
}

export function describeInputs({ key, values }) {
    const { quantity, price, cost, fixed, rate, days } = values;
    const inputs = [number(quantity), amount(price), amount(cost), `${number(rate ?? 0)}%`];
    const details = Object.entries(experiments[key]?.fields ?? {}).map(([name, [label]]) =>
        pair(label, ['topCount', 'topShare'].includes(name) ? number(values[name]) : amount(values[name])));
    return [...examples[key].fields.map((name, i) => pair(name, inputs[i])),
        pair('Monthly fixed costs', amount(fixed)), ...details,
        pair('Days from start to delivery', number(values.delivery)), pair('Days from start to paying costs', number(values.payment)),
        values.prepaid ? t('Customer pays in full at the start') : pair('Days to get paid', number(days))];
}

export function restoreDraft({ key, values }) {
    active = key;
    lastEdit = null;
    for (const [field, value] of Object.entries(values)) setValue(field, value);
}

export function calculationSnapshot() {
    if (!panel.open || panel.querySelector('input:invalid') || !cashTiming(draft(active))) return null;
    return { key: active, values: { ...draft(active) } };
}

function threshold(values, result) {
    if ('rate' in values && result.minRate !== null) {
        if (result.minRate > 100) return t('Even 100% would not cover costs.');
        return caption('Rate to break even', 'break-even point', `${number(Math.ceil(Number(result.minRate.toFixed(8)) * 100) / 100)}%`);
    }
    if (result.breakEven === null) return t('More volume alone cannot cover costs.');
    return caption('Break-even volume', 'break-even point', `${t(examples[active].fields[0])} ≥ ${number(result.breakEven)}`);
}

function partnerComparison(values) {
    const other = active === 'owned' ? 'networked' : 'owned';
    const alternative = draft(other);
    const result = calculate(alternative);
    if (!result) return '';
    const point = crossover(values, alternative);
    const line = document.createElement('p');
    line.append(pair(examples[other].title, amount(result.balance)));
    if (point) line.append(' · ', caption('Same cost at this many orders', 'cost indifference point', `≈ ${number(point)}`));
    return line;
}

function contribution(values, result) {
    const steps = document.createElement('div');
    steps.id = 'calc-contribution';
    const income = unitAmount(result.unitIncome);
    if (values.rate !== undefined) {
        const conversion = document.createElement('strong');
        conversion.textContent = `${amount(values.price)} × ${number(values.rate)}% = ${income}`;
        steps.append(caption(unitIncomeLabels[active], active === 'free_subsidy' ? 'ARPU' : null), conversion);
    }
    const equation = document.createElement('strong');
    equation.textContent = `${income} − ${amount(values.cost)} = ${unitAmount(result.unitContribution)}`;
    equation.classList.toggle('calc-loss', result.unitContribution < 0);
    steps.append(caption(contributionLabels[active] || 'Left per order', 'unit contribution margin'), equation);
    return steps;
}

function changeNote(values, result) {
    if (!lastEdit) return null;
    const { key, before } = lastEdit;
    const delta = compareEdit(before, values);
    if (!delta || before[key] === values[key]) return null;
    const example = examples[active];
    const label = key === 'days' ? 'Days to get paid' : key === 'fixed' ? 'Monthly fixed costs' : example.fields[labels.indexOf(key)];
    const format = key === 'rate' ? n => `${number(n)}%` : ['quantity', 'days'].includes(key) ? number : amount;
    const signed = n => `${n < 0 ? '−' : '+'}${unitAmount(Math.abs(n))}`;
    const note = document.createElement('div');
    note.id = 'calc-change';
    const title = document.createElement('strong');
    title.textContent = pair(label, `${format(before[key])} → ${format(values[key])}`);
    const lines = [];
    const orders = example.fields[0] === 'Orders per month';
    if (key === 'days') {
        const previous = result.receivable - delta.receivableChange;
        lines.push(pair('Awaiting payment', `${amount(previous)} → ${amount(result.receivable)}`));
    }
    if (delta.unitChange && orders) {
        const message = delta.unitChange < 0 ? '{unit} less per order across {n} orders' : '{unit} more per order across {n} orders';
        lines.push(t(message).replace('{unit}', unitAmount(Math.abs(delta.unitChange))).replace('{n}', number(values.quantity)));
    } else if (delta.unitChange) {
        lines.push(`${pair('unit contribution margin', signed(delta.unitChange))} × ${number(values.quantity)}`);
    }
    const balance = delta.balanceChange < 0 ? 'Monthly balance down {amount}' : 'Monthly balance up {amount}';
    lines.push(delta.balanceChange ? t(balance).replace('{amount}', unitAmount(Math.abs(delta.balanceChange))) : t('Monthly balance unchanged'));
    note.append(title, lines.join(getLanguage() === 'zh' ? '，' : ' · '));
    if (delta.target !== null && key !== 'quantity') {
        const target = orders ? t('At least {n} orders per month to keep the previous balance.').replace('{n}', number(delta.target))
            : pair('To keep the previous balance', `${t(example.fields[0])} ≥ ${number(delta.target)}`);
        note.append(document.createElement('br'), target);
    }
    return note;
}

function updateResult() {
    const values = draft(active);
    const result = calculate(values);
    const output = byId('calc-result');
    const formula = byId('calc-formula');
    const outstanding = byId('calc-outstanding');
    updateExperiment(active, values, Boolean(result));
    renderTiming(values);
    if (!result) {
        output.textContent = t('Check the highlighted numbers.');
        formula.textContent = outstanding.textContent = '';
        return;
    }
    const { quantity, price, rate, cost, fixed, days } = values;
    const totals = [['Monthly income', result.income], ['Monthly costs', result.expenses], [balanceLabel(active), result.balance, 'operating result']];
    const list = document.createElement('dl');
    for (const [label, value, term] of totals) {
        const row = document.createElement('div');
        const title = document.createElement('dt');
        const sum = document.createElement('dd');
        title.append(caption(label, term));
        sum.textContent = amount(value);
        sum.classList.toggle('calc-loss', value < 0);
        row.append(title, sum);
        list.append(row);
    }
    const note = document.createElement('p');
    note.append(threshold(values, result));
    output.replaceChildren(contribution(values, result), list, note);
    if (block === 'partners') output.append(partnerComparison(values));
    const change = changeNote(values, result);
    if (change) output.append(change);
    output.append(canvasCharts(values, result, examples[active].fields[0]));
    const income = [number(quantity), amount(price)];
    if (rate !== undefined) income.push(`${number(rate)}%`);
    formula.textContent = `${income.join(' × ')} − (${number(quantity)} × ${amount(cost)} + ${amount(fixed)}) = ${amount(result.balance)}`;
    const estimate = values.prepaid ? amount(0) : `${amount(result.income)} × 12 × ${days} ÷ 365 ≈ ${amount(result.receivable)}`;
    outstanding.replaceChildren(caption('Awaiting payment', 'estimated accounts receivable', estimate));
}

function setValue(key, value) {
    draft(active)[key] = value;
    // Compare delivery models at the same volume, price and payment terms.
    if ((active === 'transaction' || partnerKeys.includes(active)) && ['quantity', 'price', 'days', 'payment', 'delivery', 'prepaid'].includes(key)) {
        for (const partner of [...partnerKeys, 'transaction']) draft(partner)[key] = value;
    }
}

function changeValue(key, input) {
    // Keep the original value through intermediate keystrokes, including an empty field.
    if (lastEdit?.input !== input && (lastEdit?.key !== key || calculate(draft(active)))) {
        lastEdit = calculate(draft(active)) ? { key, before: { ...draft(active) }, input } : null;
    }
    setValue(key, input.validity.valid ? input.valueAsNumber : null);
    updateResult();
}

function syncPaymentFields() {
    const values = draft(active);
    byId('calc-prepaid').checked = values.prepaid;
    days.disabled = values.prepaid;
    days.value = values.prepaid ? 0 : values.days ?? '';
    for (const field of ['delivery', 'payment']) byId(`calc-${field}`).value = values[field] ?? '';
}

function positionChoice() {
    byId('canvas-apply').textContent = t(panel.open ? 'Apply choice and calculation →' : 'Apply this choice in Bridge →');
    const inline = panel.open && ['revenue', 'partners'].includes(block);
    const host = inline ? byId('calc-choice') : trial;
    const label = byId('canvas-question-label');
    if (label.parentElement !== host) {
        if (inline) host.append(label, byId('canvas-choice'));
        else trial.firstElementChild.after(label, byId('canvas-choice'));
    }
    byId('calc-choice').hidden = !inline;
    const parent = inline ? panel : inspector;
    if (trial.parentElement !== parent) parent.append(trial);
}

export function showCalculation(blockKey, key) {
    if (active !== key) lastEdit = null;
    block = blockKey;
    active = key;
    positionChoice();
    const example = examples[key];
    const values = draft(key);
    byId('calc-question').textContent = t(questions[block]);
    byId('calc-name').textContent = t(example.title);
    const focusField = { segments: 'quantity', value: 'price', resources: 'fixed', revenue: 'price' }[block] || 'cost';
    fields.replaceChildren();
    const names = Object.fromEntries(example.fields.map((name, i) => [labels[i], name]));
    names.fixed = key === 'separate' ? 'Fixed costs incl. shared services' : 'Monthly fixed costs';
    const terms = { cost: 'unit variable cost', fixed: 'fixed costs' };
    for (const [field, name] of Object.entries(names)) {
        const label = document.createElement('label');
        label.append(caption(name, terms[field]));
        label.classList.toggle('calc-focus', field === focusField);
        const input = document.createElement('input');
        Object.assign(input, { id: `calc-${field}`, type: 'number', required: true, min: 0, max: limits[field],
            step: field === 'quantity' ? 1 : 0.01, inputMode: field === 'quantity' ? 'numeric' : 'decimal', value: values[field] ?? '' });
        input.addEventListener('input', () => changeValue(field, input));
        label.append(input);
        fields.append(label);
    }
    byId('calc-days-label').replaceChildren(caption('Days to get paid', 'average collection period'));
    configureExperiment(key, values, () => {
        lastEdit = null;
        byId('calc-change')?.remove();
        updateExperiment(active, values, Boolean(calculate(values)));
    });
    syncPaymentFields();
    updateResult();
}

export function initCalculation() {
    panel.addEventListener('focusout', event => {
        if (lastEdit?.input === event.target && calculate(draft(active))) lastEdit.input = null;
    });
    panel.addEventListener('toggle', positionChoice);
    days.addEventListener('input', () => changeValue('days', days));
    for (const field of ['delivery', 'payment', 'prepaid']) {
        const input = byId(`calc-${field}`);
        input.addEventListener('input', () => {
            lastEdit = null;
            setValue(field, field === 'prepaid' ? input.checked : input.validity.valid ? input.valueAsNumber : null);
            if (field === 'prepaid') {
                if (draft(active).days === null) setValue('days', 0);
                syncPaymentFields();
            }
            updateResult();
        });
    }
    byId('calc-reset').addEventListener('click', () => {
        lastEdit = null;
        drafts.delete(active);
        if (partnerKeys.includes(active) || active === 'transaction') {
            for (const key of [...partnerKeys, 'transaction']) drafts.delete(key);
        }
        showCalculation(block, active);
    });
}
