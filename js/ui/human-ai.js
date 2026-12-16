import { humanAIFlow } from '../data/human-ai.js';
import { projectUnit, organizationModels, unitRole } from '../data/organization-models.js';
import { delegationModes as modes, matters, rights } from '../data/organization-impact.js';
import { escapeHtml } from '../core/html.js';
import { t, labelSeparator } from '../i18n/i18n.js';

const text = key => escapeHtml(t(key));
const svgNS = 'http://www.w3.org/2000/svg';

function panel(className, html) {
    const node = document.createElement('div');
    node.className = className;
    node.dataset.noTranslate = '';
    node.hidden = true;
    node.innerHTML = html;
    return node;
}

function description(flow, port, names) {
    const { task, interrupted, manual, gaps, conflict, takeover, live } = flow;
    const matter = matters[task.matter];
    let summary = text('Two tasks share a platform. A bad rule can affect both.');
    if (manual) summary = text('People handle both tasks. No AI delegation.');
    else if (interrupted) summary = text('Both tasks stop. Verify the last handoff before taking over.');
    else if (task.escalated) summary = `${text(matter.event)} · ${text('Take over')} → ${text(matter.decision)}`;
    else if (port === 0) summary = text('AI gathers sources. People verify the original evidence.');
    else if (port === 2) {
        summary = live && task.mode !== 'draft'
            ? `${text(modes[task.mode])}${labelSeparator()}${text(matter.action)} · ${text(matter.event)} → ${text(matter.decision)}`
            : text('AI prepares a proposal. People decide exceptions.');
    }
    if (takeover && port !== null) summary = `${text(names[port])}${labelSeparator()}${summary}`;
    const alerts = gaps.map(field => `${t(rights[field])}${labelSeparator()}${t('Unassigned')}`);
    if (task.pending) alerts.push(t('Confirm roles for this form'));
    if (conflict) alerts.push(t('Check results independently of the handler.'));
    if (!task.independent) alerts.push(t('No independent review required'));
    if (task.quality === 'failed' && !manual) alerts.push(t('Verification failed. Stop and recheck affected cases.'));
    const fields = ['execute', 'review', 'exception', 'owner'];
    if (task.mode === 'auto') fields.splice(1, 0, ...(takeover ? ['pause', 'resume'] : ['rules','pause']));
    else if (!takeover) fields.splice(1, 0, 'approve');
    const labels = fields.map(field => {
        const name = field === 'execute' && takeover ? 'Take over' : rights[field];
        return `<span>${text(name)}${labelSeparator()}<b>${text(task.assignments[field] || 'Unassigned')}</b></span>`;
    });
    return `<p>${summary}</p>${alerts.length ? `<p class="ha-warning">! ${escapeHtml(alerts.join(' · '))}</p>` : ''}<div class="ha-duties">${labels.join('')}</div>`;
}

// These controls are local to one inspector. They never edit the delegation history.
export class HumanAILens {
    constructor(renderer) {
        this.renderer = renderer;
        this.reset();
        this.head = panel('ha-head', `<div class="ha-context"><b></b><label><input type="checkbox"><span></span></label></div>
            <div class="ha-nodes" role="group">${[0,1,2].map(i => `<button type="button" data-agent="${i}"><i aria-hidden="true"></i><span></span></button>`).join('')}</div>`);
        this.note = panel('ha-note', '<div class="ha-key"></div><div class="ha-reading" role="status"></div>');
        renderer.viewport.before(this.head);
        renderer.viewport.after(this.note);
        this.ports = [...this.head.querySelectorAll('button')];
        this.ports.forEach((button, i) => button.onclick = () => {
            renderer.select(null, this.port === i ? null : i);
        });
        this.check = this.head.querySelector('input');
        this.check.onchange = () => {
            this.outage = this.check.checked;
            renderer.select(null);
        };
        this.svg = document.createElementNS(svgNS, 'svg');
        this.svg.classList.add('ha-routes');
        this.svg.setAttribute('aria-hidden','true');
        this.svg.dataset.noTranslate = '';
        this.resizeObserver = new ResizeObserver(() => this.draw());
    }

    reset() {
        this.port = null;
        this.outage = false;
    }

    update(role, unit) {
        const { modelKey, lens, viewport, delegation } = this.renderer;
        const active = lens === 'human-ai';
        this.head.hidden = this.note.hidden = !active;
        if (!active) {
            this.svg.remove();
            this.resizeObserver.disconnect();
            this.flow = null;
            return;
        }
        if (this.svg.parentNode !== viewport) {
            viewport.append(this.svg);
            this.resizeObserver.observe(viewport);
        }
        const flow = this.flow = humanAIFlow(modelKey, delegation, this.outage);
        const { live, task, manual, interrupted, takeover, paths } = flow;
        const action = live && ['auto', 'confirm'].includes(task.mode) ? matters[task.matter].action : 'Prepare a plan';
        const names = ['Gather evidence', 'Shared AI', action];
        if (manual) this.reset();
        const source = live ? `${t('Current assignment')} · ${t(matters[task.matter].name)}` : t('Parallel tasks · example');
        this.head.querySelector('b').textContent = `${source} · ${t(modes[task.mode])}`;
        this.head.querySelector('label span').textContent = t('Simulate platform outage');
        this.check.disabled = manual;
        this.check.checked = interrupted;
        this.head.dataset.state = manual ? 'manual' : takeover ? 'takeover' : 'active';
        this.head.toggleAttribute('data-risk', !!(flow.gaps.length || flow.conflict || task.pending || task.quality === 'failed' || !task.independent));
        this.head.querySelector('.ha-nodes').setAttribute('aria-label', t('Human + AI'));
        this.ports.forEach((button, i) => {
            button.querySelector('span').textContent = t(names[i]);
            button.disabled = manual;
            button.setAttribute('aria-pressed', String(i === this.port));
            button.querySelector('i').textContent = takeover ? '×' : i === 1 ? 'AI' : i === 0 ? '1' : '2';
        });
        this.note.querySelector('.ha-key').innerHTML = [
            ...(organizationModels[modelKey].reporting.length ? [['reports','Reporting']] : []),
            ...(manual ? [] : [takeover ? ['takeover','Take over'] : ['delegate','Delegate'], ['review','Review or escalate']])
        ].map(([key, label]) => `<span class="ha-${key}">${text(label)}</span>`).join('');
        const reading = description(flow, this.port, names);
        if (this.reading !== reading) {
            this.note.querySelector('.ha-reading').innerHTML = reading;
            this.reading = reading;
        }
        this.svg.replaceChildren();
        this.routes = paths.map(path => {
            const { type, port, unit: target, field } = path;
            const selected = (this.port === null || this.port === port) && (role === null || (unit === null ? unitRole(target) === role : unit === target));
            const group = document.createElementNS(svgNS, 'g');
            group.dataset.field = field;
            group.dataset.target = target;
            group.dataset.port = port;
            group.setAttribute('opacity', selected ? '1' : '.13');
            group.classList.add(`ha-${type}`);
            group.innerHTML = `<path fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-dasharray="${type === 'review' ? '1 5' : '7 5'}"/>
                <circle r="4.5" stroke="white" stroke-width="1.5" fill="currentColor"/>`;
            this.svg.append(group);
            return { ...path, line: group.firstElementChild, end: group.lastElementChild, selected };
        });
        if (this.renderer.isFallback) this.draw();
    }

    // Follow the projected centres of the actual meshes, including during morphs.
    draw() {
        if (!this.flow || !this.routes.length) return;
        const r = this.renderer;
        const width = this.svg.clientWidth;
        const height = this.svg.clientHeight;
        if (!width || !height) return;
        const fallback = r.isFallback && r.viewport.querySelector('svg:not(.ha-routes)');
        const scale = fallback && Math.min(fallback.clientWidth / 11, fallback.clientHeight / 8);
        const positions = organizationModels[r.modelKey].positions;
        for (const { port, unit, field, line, end } of this.routes) {
            let x, y;
            if (fallback) {
                const [px, py] = projectUnit(positions[unit]);
                x = width / 2 + px * scale;
                y = height / 2 - py * scale;
            } else {
                const mesh = r.nodeMeshes[unit];
                if (!mesh || !r.camera) continue;
                const point = mesh.getWorldPosition(new r.three.Vector3()).project(r.camera);
                x = (1 + point.x) * width / 2;
                y = (1 - point.y) * height / 2;
            }
            const start = width * (port * 2 + 1) / 6;
            const bend = field === 'execute' ? (port === 0 ? -1 : 1) * width * .12
                : field === 'exception' ? width * .15 : field === 'pause' ? -width * .15 : 0;
            line.setAttribute('d', `M${start} 0 C${start+bend} ${y*.44} ${x+bend} ${y*.6} ${x} ${y}`);
            end.setAttribute('cx', x);
            end.setAttribute('cy', y);
        }
    }
}
