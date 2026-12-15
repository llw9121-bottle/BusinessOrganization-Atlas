import { t, getLanguage } from '../i18n/i18n.js';

const number = value => value.toLocaleString(getLanguage(), { maximumFractionDigits: 2 });

function element(tag, text) {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    return node;
}

function figure(id, title) {
    const node = element('figure');
    node.id = id;
    node.append(element('figcaption', title));
    return node;
}

// Each strip has the same scale as its text legend. The legend also serves as
// the accessible alternative, including when the SVG is not displayed.
function strip(chart, sections, markers, items) {
    const make = (tag, attrs) => {
        const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
        for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
        return node;
    };
    const svg = make('svg', { viewBox: '0 0 300 24', preserveAspectRatio: 'none', 'aria-hidden': true });
    let start = 0;
    for (const [tone, fraction] of sections) {
        const width = fraction * 288;
        if (width > 0) svg.append(make('rect', { class: tone, x: 6 + start, y: 6, width, height: 12 }));
        start += width;
    }
    for (const [tone, fraction] of markers) {
        const x = 6 + 288 * fraction;
        svg.append(tone === 'now'
            ? make('circle', { class: tone, cx: x, cy: 12, r: 5 })
            : make('rect', { class: tone, x: x - 1, y: 1, width: 2, height: 22 }));
    }
    const legend = element('div');
    legend.className = 'calc-legend';
    for (const [tone, name, value] of items) {
        const item = element('span', `${t(name)} `);
        item.className = tone;
        item.append(element('b', value));
        legend.append(item);
    }
    chart.append(svg, legend);
}

function splitChart({ fixed }, { income, variableCosts, balance, expenses }) {
    const chart = figure('calc-split', t('Per ¥100 of revenue'));
    if (!income) {
        chart.append(element('span', t('No revenue to split this month.')));
        return chart;
    }
    const loss = balance < 0;
    const perHundred = value => `¥${number(100 * value / income)}`;
    const scale = Math.max(income, expenses);
    // On a loss, draw the full costs and mark the funding gap beneath them.
    strip(chart, [['variable', variableCosts / scale], ['fixed', fixed / scale], ['surplus', Math.max(0, balance) / scale]],
        loss ? [['limit', income / scale]] : [], [
            ['variable', 'Variable costs', perHundred(variableCosts)],
            ['fixed', 'Fixed costs', perHundred(fixed)],
            [loss ? 'loss' : 'surplus', loss ? 'Shortfall' : 'Surplus', perHundred(Math.abs(balance))]
        ]);
    if (loss) {
        const gap = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        gap.setAttribute('class', 'loss');
        gap.setAttribute('x', 6 + 288 * income / scale);
        gap.setAttribute('width', 288 * -balance / scale);
        gap.setAttribute('y', 19);
        gap.setAttribute('height', 4);
        chart.querySelector('svg').append(gap);
    }
    return chart;
}

function volumeChart({ quantity }, { breakEven, balance, unitContribution }, volumeLabel) {
    const chart = figure('calc-volume', t(volumeLabel));
    if (breakEven === null || !unitContribution) {
        const reason = unitContribution < 0 ? 'Each extra unit increases the loss.' :
            breakEven === null ? 'More volume alone cannot cover costs.' : 'Every volume breaks even.';
        chart.append(element('span', t(reason)));
        return chart;
    }
    const scale = Math.max(quantity, breakEven, 1) * 1.18;
    const point = breakEven / scale;
    strip(chart, [['below', point], ['above', 1 - point]], [['limit', point], ['now', quantity / scale]], [
        ['now', 'Current volume', number(quantity)], ['limit', 'Break-even', number(breakEven)]
    ]);
    const gap = quantity - breakEven;
    const message = !balance ? 'Exactly breaking even' : !gap ? 'Minimum whole volume reached' :
        gap > 0 ? 'Above break-even by {n}' : 'Below break-even by {n}';
    chart.append(element('span', t(message).replace('{n}', number(Math.abs(gap)))));
    return chart;
}

export function canvasCharts(values, result, volumeLabel) {
    const charts = element('div');
    charts.className = 'calc-charts';
    charts.append(splitChart(values, result), volumeChart(values, result, volumeLabel));
    return charts;
}
