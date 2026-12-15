import { experiments, experiment, cashTiming } from '../data/canvas-experiments.js';
import { limits } from '../data/canvas-math.js';
import { getLanguage, labelSeparator, t } from '../i18n/i18n.js';

const byId = id => document.getElementById(id);
const panel = byId('calc-experiment');
const fields = byId('calc-experiment-fields');
const number = n => n.toLocaleString(getLanguage(), { maximumFractionDigits: 2 });
const amount = n => `¥${number(n)}`;
const pair = (name, value) => `${t(name)}${labelSeparator()}${value}`;
const moneyLine = (name, value) => ({ text: pair(name, amount(value)), loss: value < 0 });
const dayText = n => t('Day {n}').replace('{n}', number(n));

export function experimentSummary(key, values) {
    const result = experiment(key, values);
    if (!result) return [];
    switch (key) {
        case 'separate':
            return [moneyLine('Balance after splitting', result.alternative), moneyLine('Change in monthly balance', result.difference)];
        case 'catalog':
            return [moneyLine('Bestseller contribution', result.head), moneyLine('Niche contribution', result.tail),
                { text: t('Equal cost per title, before fixed costs.') }];
        case 'platform':
            return [moneyLine('Balance with extra subsidy', result.alternative),
                result.limit === null ? { text: t('No room for extra subsidies.') } : moneyLine('Extra per order before a loss', result.limit)];
        case 'free_subsidy':
            if (result.actual === null) return [{ text: t('No paying users to share the costs.') }];
            return [{ text: pair('Free users per payer', number(result.actual)) },
                { text: result.deficit ? t('Payers cannot cover their own costs and fixed costs.') :
                    result.capacity === null ? t('No extra cost per free user.') : pair('Affordable average after fixed costs', number(result.capacity)) }];
        case 'licensing':
            return [moneyLine('Balance with revenue sharing', result.shared), moneyLine('Balance with full rights', result.alternative),
                { text: result.threshold === null ? t('Full rights add no income per license.') : pair('Licenses to cover extra R&D', number(result.threshold)) }];
    }
}

export function configureExperiment(key, values, onEdit) {
    const spec = experiments[key];
    panel.hidden = !spec;
    fields.replaceChildren();
    if (!spec) return;
    panel.querySelector('summary').textContent = t(spec.question);
    for (const [name, [label]] of Object.entries(spec.fields)) {
        const wrapper = document.createElement('label');
        const input = document.createElement('input');
        wrapper.textContent = t(label);
        input.setAttribute('aria-describedby', 'calc-experiment-result');
        Object.assign(input, { id: `calc-${name}`, type: 'number', min: 0, max: name === 'topShare' ? 100 : limits.fixed,
            inputMode: name === 'topCount' ? 'numeric' : 'decimal', step: name === 'topCount' ? 1 : 0.01,
            required: true, value: values[name] ?? '' });
        input.addEventListener('input', () => {
            input.setCustomValidity('');
            values[name] = input.validity.valid ? input.valueAsNumber : null;
            onEdit();
        });
        wrapper.append(input);
        fields.append(wrapper);
    }
}

export function updateExperiment(key, values, valid) {
    if (!experiments[key]) return;
    const output = byId('calc-experiment-result');
    const first = fields.querySelector('input');
    first?.setCustomValidity('');
    output.classList.remove('calc-loss');
    if (!valid) {
        output.textContent = '';
        return;
    }
    const summary = experimentSummary(key, values);
    if (summary.length) {
        output.replaceChildren(...summary.map(({ text, loss }) => {
            const line = document.createElement('span');
            line.textContent = text;
            line.classList.toggle('calc-loss', Boolean(loss));
            return line;
        }));
        return;
    }
    output.classList.add('calc-loss');
    if (fields.querySelector(':invalid')) {
        output.textContent = t('Check the highlighted numbers.');
        return;
    }
    const warning = t(key === 'catalog' ? 'Check the title count and sales share against the catalog.' : 'Shared costs cannot exceed fixed costs.');
    first.setCustomValidity(warning);
    output.textContent = warning;
}

export function renderTiming(values) {
    const timeline = byId('calc-timeline');
    const timing = cashTiming(values);
    timeline.replaceChildren();
    if (!timing) {
        timeline.textContent = t('Check the highlighted numbers.');
        return;
    }
    const events = [[values.payment, 'Pay costs'], [values.delivery, 'Deliver']];
    if (timing.advance !== null) events.push([timing.receipt, 'Get paid']);
    const stages = document.createElement('ol');
    for (const day of [...new Set(events.map(([d]) => d))].sort((a, b) => a - b)) {
        const stage = document.createElement('li');
        const label = document.createElement('strong');
        label.textContent = dayText(day);
        stage.append(label, events.filter(([d]) => d === day).map(([, name]) => t(name)).join(' · '));
        stages.append(stage);
    }
    const timingText = timing.gap > 0 ? 'Pay {n} days before collection' : timing.gap < 0 ? 'Collect {n} days before payment' : 'Pay and collect on the same day';
    const note = document.createElement('p');
    note.textContent = timing.advance === null ? t('No revenue to recover costs.') :
        `${t(timingText).replace('{n}', number(Math.abs(timing.gap)))} · ${pair('Estimated cost advance', amount(timing.advance))}`;
    timeline.append(stages, note);
    if (timing.shortfall && timing.advance !== null) timeline.append(t('Revenue does not cover variable costs.'));
}
