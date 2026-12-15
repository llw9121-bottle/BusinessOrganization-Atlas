import { followUp, compareCalculations, reviewRoles } from '../data/canvas-review.js';
import { organizationModels } from '../data/organization-models.js';
import { escapeHtml } from '../core/html.js';
import { getLanguage, labelSeparator, t } from '../i18n/i18n.js';

const number = n => n.toLocaleString(getLanguage(), { maximumFractionDigits: 2 });
const amount = n => `¥${number(n)}`;
const pair = (key, value) => `${t(key)}${labelSeparator()}${value}`;
const signed = n => `${n < 0 ? '−' : '+'}${amount(Math.abs(n))}`;

export function renderReview(calculation, form) {
    const panel = document.getElementById('bridge-review');
    panel.replaceChildren();
    panel.hidden = !calculation;
    if (!calculation) return;
    const { label, value, action, count } = followUp(calculation);
    const heading = document.createElement('h4');
    heading.textContent = value === null ? t('Open model') : pair(label, count ? number(value) : amount(value));
    const note = document.createElement('p');
    note.textContent = t(action);
    panel.append(heading, note);
    reviewRoles[form].forEach((index, i) => {
        const line = document.createElement('span');
        const button = document.createElement('button');
        button.type = 'button';
        button.textContent = t(organizationModels[form].roles[index]);
        button.setAttribute('aria-controls', 'model-roles bridge-diagram-reading');
        button.addEventListener('click', () => {
            const role = document.querySelector(`#model-roles [data-role-index="${index}"]`);
            if (role.getAttribute('aria-pressed') !== 'true') role.click();
            role.focus({ preventScroll: true });
            role.scrollIntoView({ block: 'center' });
        });
        line.append(pair(i ? 'Work with' : 'Suggested lead', ''), button);
        panel.append(line);
    });
}

function describeChange({ key, label, from, to }) {
    if (key === 'prepaid') return to ? t(label) : t('Payment after delivery');
    const format = ['rate', 'topShare'].includes(key) ? n => `${number(n)}%` :
        ['quantity', 'topCount', 'delivery', 'payment', 'days'].includes(key) ? number : amount;
    return pair(label, `${format(from)} → ${format(to)}`);
}

export function comparisonSummary(a, b) {
    const diff = compareCalculations(a.calculation, b.calculation);
    if (!diff) return '';
    const parts = [];
    if (!diff.comparable) {
        parts.push(t('Different examples. Compare the assumptions separately.'));
    } else {
        if (diff.changed.length) parts.push(diff.changed.map(describeChange).join(' · '));
        const direction = diff.balance < 0 ? 'Monthly balance down {amount}' : 'Monthly balance up {amount}';
        if (diff.alternative && b.calculation.key !== 'catalog') {
            parts.push(Math.abs(diff.balance) >= 0.005 ? pair('Current monthly balance', signed(diff.balance)) : t('Original monthly balance unchanged'));
        } else {
            parts.push(Math.abs(diff.balance) >= 0.005 ? t(direction).replace('{amount}', amount(Math.abs(diff.balance))) : t('Monthly balance unchanged'));
        }
        if (diff.alternative && Math.abs(diff.alternative.to - diff.alternative.from) >= 0.005) {
            parts.push(describeChange(diff.alternative));
        }
        for (const [key, value] of [['Monthly income', diff.income], ['Monthly costs', diff.expenses],
            ['Estimated cost advance', diff.advance], ['Awaiting payment', diff.outstanding]]) {
            if (Math.abs(value) >= 0.005) parts.push(pair(key, signed(value)));
        }
    }
    const lead = organizationModels[b.primary].roles[reviewRoles[b.primary][0]];
    return `<div class="compare-calculation"><strong>A → B · ${escapeHtml(parts.join(' · '))}</strong>` +
        `<p>B · ${escapeHtml(pair('Suggested lead', t(lead)))} · ${escapeHtml(t(followUp(b.calculation).action))}</p></div>`;
}
