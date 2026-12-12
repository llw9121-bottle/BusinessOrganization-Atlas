import { labelSeparator, t } from '../i18n/i18n.js';
import { ROLE_COLORS } from './organization-model-renderer.js';

export function modelTitle(renderer) {
    const lens = renderer.lenses.querySelector('[aria-pressed="true"]').textContent;
    return `${renderer.content.label} · ${lens}`;
}

async function rasterize(svg) {
    svg.setAttribute('width', 1320);
    svg.setAttribute('height', 960);
    const image = new Image();
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`;
    await image.decode();
    return image;
}

export async function downloadModel(renderer) {
    const title = modelTitle(renderer);
    const { roles } = renderer.content;
    const filename = `atlas-${renderer.modelKey}-${renderer.lens}.png`;
    const capture = renderer.capture();
    const image = capture instanceof SVGElement ? await rasterize(capture) : capture;
    const frame = document.createElement('canvas');
    frame.width = 1600;
    frame.height = 1160;
    const ctx = frame.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, frame.width, frame.height);
    ctx.fillStyle = '#16181d';
    ctx.font = `600 44px ${getComputedStyle(document.body).fontFamily}`;
    ctx.fillText(title, 56, 78, 1488);
    const scale = Math.min(1500 / image.width, 900 / image.height);
    const w = image.width * scale, h = image.height * scale;
    ctx.drawImage(image, (frame.width - w) / 2, (frame.height - h) / 2, w, h);
    ctx.font = `500 30px ${getComputedStyle(document.body).fontFamily}`;
    roles.forEach((role, i) => {
        const x = 56 + i * 504;
        ctx.fillStyle = ROLE_COLORS[i];
        ctx.fillRect(x, 1074, 30, 30);
        ctx.fillStyle = '#16181d';
        ctx.fillText(role, x + 50, 1100, 430);
    });
    const blob = await new Promise(resolve => frame.toBlob(resolve));
    if (!blob?.size) throw new Error('PNG encoding failed');
    const link = document.createElement('a');
    link.download = filename;
    link.href = URL.createObjectURL(blob);
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
}

function element(tag, value) {
    const node = document.createElement(tag);
    node.textContent = value;
    return node;
}

// beforeprint is synchronous, so use the live canvas copy or a self-contained SVG.
export function buildReport({ renderer, view }, compare) {
    const report = document.getElementById('scenario-report');
    const value = id => document.getElementById(id).textContent;
    const section = title => {
        const block = document.createElement('section');
        block.append(element('h2', t(title)));
        report.append(block);
        return block;
    };
    report.replaceChildren(element('h1', t('Scenario report')));
    const primaryLabel = document.querySelector('[data-model-view="primary"] span').textContent;
    const formLabel = view === 'primary' ? primaryLabel : t('Also consider');
    const summary = section(formLabel + labelSeparator() + renderer.content.label);
    summary.className = 'report-summary';
    summary.append(element('p', value('bridge-plain')), element('strong', t('A small experiment to try')),
        element('p', value('bridge-experiment')));
    const choices = section('Your business choices');
    for (const field of document.querySelectorAll('.scenario-field')) {
        const row = document.createElement('p');
        row.append(element('strong', field.firstElementChild.textContent), `  ${field.querySelector('.scenario-value').textContent}`);
        choices.append(row);
    }
    const rationale = section(value('bridge-fit-state'));
    rationale.append(element('strong', `${primaryLabel}${labelSeparator()}${value('bridge-primary')} · ${t('Also consider')}${labelSeparator()}${value('bridge-adjacent')}`),
        element('p', value('bridge-fit-summary')));
    for (const reason of document.querySelectorAll('#bridge-structure-diagram > p, #bridge-structure-diagram > h4, #bridge-structure-diagram > ul')) {
        rationale.append(reason.cloneNode(true));
    }
    const model = section(modelTitle(renderer));
    const figure = document.createElement('figure');
    const legend = document.createElement('figcaption');
    renderer.content.roles.forEach(role => legend.append(element('span', role)));
    figure.append(renderer.capture(), legend);
    model.append(figure, element('p', renderer.content.captions[renderer.lens]), element('p', value('bridge-power')));
    section('Key risk').append(element('p', value('bridge-risk')));
    if (compare) {
        const details = document.querySelector('#scenario-comparison .compare-details');
        if (details) section('Your comparison').append(details.cloneNode(true));
    }
    report.append(element('p', t('Interpretation, not a diagnosis.')));
}
