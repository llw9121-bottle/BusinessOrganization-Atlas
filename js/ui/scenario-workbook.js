import { workbook } from '../core/workbook.js';
import { delegationReport } from './organization-impact.js';
import { t } from '../i18n/i18n.js';
import { bridgeGroups } from '../data/bridge.js';
import { forms } from '../data/forms.js';
import { modelProfiles } from '../data/model-profiles.js';
import { calculate, examples, unitIncomeLabels } from '../data/canvas-math.js';
import { cashTiming, experiment, experiments } from '../data/canvas-experiments.js';
import { followUp, reviewRoles } from '../data/canvas-review.js';
import { organizationModels } from '../data/organization-models.js';

function estimateSheet({ key, values }, prefix) {
    const base = calculate(values);
    const timing = cashTiming(values);
    const trial = experiment(key, values);
    const { fields, title } = examples[key];
    const rows = [[t(title), t('Monthly example (CNY)')]];
    const input = (label, value) => {
        rows.push([t(label), value]);
        return `B${rows.length}`;
    };
    const result = (label, formula, value, format) => input(label, { formula, value, format });
    const quantity = input(fields[0], values.quantity);
    const price = input(fields[1], values.price);
    const cost = input(fields[2], values.cost);
    const fixed = input('Monthly fixed costs', values.fixed);
    const rate = fields[3] ? input(fields[3], values.rate) : null;
    const delivery = input('Days from start to delivery', values.delivery);
    const payment = input('Days from start to paying costs', values.payment);
    const days = input('Days to get paid', values.prepaid ? 0 : values.days);
    const prepaid = input('Prepaid in full (1 = yes, 0 = no)', Number(values.prepaid));
    const extra = {};
    for (const [name, [label]] of Object.entries(experiments[key]?.fields ?? {})) extra[name] = input(label, values[name]);
    const variable = `${quantity}*${cost}`;
    const unitIncome = rate ? result(unitIncomeLabels[key], `ROUND(${price}*${rate}/100,6)`, base.unitIncome, 'unit') : price;
    const margin = result('unit contribution margin', `ROUND(${unitIncome}-${cost},6)`, base.unitContribution, 'unit');
    const income = result('Monthly income', `${quantity}*${unitIncome}`, base.income);
    const expenses = result('Monthly costs', `${variable}+${fixed}`, base.expenses);
    const balance = result('Monthly balance', `${income}-${expenses}`, base.balance);
    result(`${t('Break-even volume')} · ${t(fields[0])}`, `IF(${margin}>0,ROUNDUP(ROUND(${fixed}*1000000,0)/ROUND(${margin}*1000000,0),0),IF(AND(${margin}=0,${fixed}=0),0,""))`, base.breakEven, 'count');
    result('Awaiting payment', `IF(${prepaid},0,${income}*12*${days}/365)`, timing.outstanding);
    result('Estimated cost advance', `IF(AND(${income}=0,${variable}>0),"",IF(${prepaid},0,${variable}*12*MAX(0,${delivery}+${days}-${payment})/365))`, timing.advance);
    if (key === 'platform') {
        result('Balance with extra subsidy', `${balance}-${quantity}*${extra.subsidy}`, trial.alternative);
        result('Extra per order before a loss', `IF(AND(${quantity}>0,${balance}>=0),ROUNDDOWN(ROUND(${balance},6)/${quantity},2),"")`, trial.limit);
    }
    if (key === 'separate') result('Balance after splitting', `${balance}+${extra.shared}-${extra.standalone}`, trial.alternative);
    if (key === 'licensing') {
        result('Balance with full rights', `${quantity}*${price}-${expenses}-${extra.research}`, trial.alternative);
        const retained = `ROUND(${price}*(100-${rate})*10000,0)`;
        result('Licenses to cover extra R&D', `IF(${retained}>0,ROUNDUP(ROUND(${extra.research}*1000000,0)/${retained},0),"")`, trial.threshold, 'count');
    }
    if (key === 'catalog') {
        const head = result('Bestseller contribution', `${income}*${extra.topShare}/100-${extra.topCount}*${cost}`, trial.head);
        result('Niche contribution', `${income}-${variable}-${head}`, trial.tail);
    }
    if (key === 'free_subsidy') {
        const payers = `(${quantity}*${rate}/100)`;
        result('Free users per payer', `IF(${payers}>0,100/${rate}-1,"")`, trial.actual);
        result('Affordable average after fixed costs', `IF(${payers}*${cost}>0,MAX(0,(${income}-${fixed})/(${payers}*${cost})-1),"")`, trial.capacity);
    }
    return { name: prefix + t('Business assumptions'), widths: [58, 36], rows };
}

export function scenarioWorkbook({ result, baseline, view, delegation }, { compare, includeNumbers, includeDelegation }) {
    const scenarios = compare ? [baseline, result] : [result];
    const headings = compare ? [`A · ${t('Saved scenario')}`, `B · ${t('Current scenario')}`] : [t('Current scenario')];
    const rows = [[t('Scenario report'), ...headings]];
    const add = (label, value) => rows.push([t(label), ...scenarios.map(value)]);
    const alternative = !compare && view === 'adjacent';
    const form = s => alternative ? s.adjacent : s.primary;
    for (const [group, label] of Object.entries({ customer: 'Customers', value: 'Value / work', economics: 'Economics', boundary: 'Boundary' })) {
        add(label, s => t(bridgeGroups[group].options[s.selection[group]].label));
    }
    add('Organizational form', s => t(forms[s.primary].name));
    add('Also consider', s => t(forms[s.adjacent].name));
    if (alternative) rows.push([t('Current scenario'), t(forms[result.adjacent].name)]);
    add('Decision making', s => t(forms[form(s)].power));
    add('Coordination mechanism', s => t(forms[form(s)].coordination));
    add('Main advantage', s => t(modelProfiles[form(s)].value));
    add('Key risk', s => t(form(s) === s.primary ? s.tension.body : modelProfiles[form(s)].tension));
    add('Management focus', s => t(form(s) === s.primary ? s.tension.response : modelProfiles[form(s)].response));
    const sheets = [{ name: t('Scenario report'), widths: compare ? [30, 54, 54] : [32, 78], rows }];
    if (includeDelegation && delegation) sheets.push(delegationReport(delegation));
    if (includeNumbers && scenarios.some(s => s.calculation)) {
        add('Suggested lead', s => s.calculation ? t(organizationModels[form(s)].roles[reviewRoles[form(s)][0]]) : '');
        add('Work with', s => s.calculation ? t(organizationModels[form(s)].roles[reviewRoles[form(s)][1]]) : '');
        add('A small experiment to try', s => s.calculation ? t(followUp(s.calculation).action) : '');
        scenarios.forEach((s, i) => {
            if (s.calculation) sheets.push(estimateSheet(s.calculation, compare ? ['A · ', 'B · '][i] : ''));
        });
    }
    return workbook(sheets);
}
