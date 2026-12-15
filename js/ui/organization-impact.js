import { organizationModels } from '../data/organization-models.js';
import { activeRights, compareTasks, copyTask, createDraft, createTaskHistory, dutyLabels, inspectTask, matters, rights, roleChanges } from '../data/organization-impact.js';
import { forms } from '../data/forms.js';
import { t, labelSeparator } from '../i18n/i18n.js';
import { escapeHtml } from '../core/html.js';
import { ai } from '../i18n/ai-lenses.js';
import { invalidateRuleDrill, startRuleDrill } from './ai-lenses.js';

const text = key => escapeHtml(t(key));
const modes = { manual: 'Manual', draft: 'AI proposes', confirm: 'AI acts after approval', auto: 'AI acts within rules' };
const summaries = {
    manual: 'People prepare, approve and carry out each plan.',
    draft: 'AI proposes a plan. Who still has to check and approve it?',
    confirm: 'AI acts only after a person approves each plan.',
    auto: 'AI can perform the standard action only. People decide exceptions.'
};
const risks = {
    pause: 'Errors can spread unchecked. Assign a backup or require approval.',
    missing: 'Unassigned. Choose a responsible person before proceeding.',
    self: 'The handler is also the reviewer. Assign a second person.',
    independence: 'Check that two different people handle and review the case.',
    failed: 'Verification failed. Stop and recheck affected cases.',
    unknown: 'Quality unverified. Check a sample before expanding.'
};
const missingConsequences = {
    execute: 'No one can take over. Assign a handler.',
    exception: 'Exceptions stall without a decision. Assign a decision maker.',
    owner: 'No one is accountable for the outcome. Assign an owner.'
};
const changes = { removed: 'Moved away', added: 'New duties', kept: 'Retained' };
const option = (value, label, selected) => `<option value="${escapeHtml(value)}"${selected === value ? ' selected' : ''}>${text(label)}</option>`;

function issueLabel({ id, field }) {
    return id === 'missing' ? missingConsequences[field] ?? risks.missing : risks[id];
}

function riskList(side) {
    const items = side.issues.map(issue => `<li>${issue.field ? `<b>${text(rights[issue.field])}</b>${labelSeparator()}` : ''}${text(issueLabel(issue))}</li>`);
    if (side.pending) items.unshift(`<li>${text('Confirm roles for this form')}</li>`);
    return items.length ? `<ul>${items.join('')}</ul>` : text('No flagged gaps');
}

function comparisonSummary({ before, after, comparable, changed }) {
    return !comparable ? 'Different cases or forms. Separate examples only.'
        : !changed ? 'A and B match.'
        : after.approvals < before.approvals ? 'One less approval per standard case. Who can stop an error?'
        : after.approvals > before.approvals ? 'One more approval per standard case. Who will handle the queue?'
        : 'Standard approvals are unchanged. Who carries the risk?';
}

function delegationRows(sides, riskCell) {
    function review(side) {
        if (!side.independent) return 'Not required';
        if (!side.assignments.execute || !side.assignments.review) return 'Unassigned';
        if (side.assignments.execute !== side.assignments.review) return 'Different roles';
        return { same: 'Same person', other: 'Different person', unknown: 'Not confirmed' }[side.reviewer];
    }
    const fields = ['plan','check','approve','rules','deliver','execute','exception','pause','resume','review','owner'];
    return [
        ['approvals', 'Approvals per standard case', sides.map(s => s.approvals)],
        ['path', 'Active path', sides.map(s => t(s.escalated ? matters[s.matter].event : matters[s.matter].action))],
        ['risks', 'Outstanding risks', sides.map(riskCell)],
        ...fields.filter(key => sides.some(side => side.assignments[key] != null)).map(key =>
            [key, dutyLabels[key], sides.map(({ assignments }) => t(assignments[key] == null ? 'Not required' : assignments[key] || 'Unassigned'))]),
        ['independent', 'Require independent review', sides.map(s => t(review(s)))]
    ];
}

export function delegationReport({ baseline, current }) {
    const comparison = compareTasks(baseline ?? current, current);
    const sides = baseline ? [comparison.before, comparison.after] : [comparison.after];
    const risksFor = side => {
        const items = side.issues.map(issue => (issue.field ? t(rights[issue.field]) + labelSeparator() : '') + t(issueLabel(issue)));
        if (side.pending) items.unshift(t('Confirm roles for this form'));
        return items.join('\n') || t('No flagged gaps');
    };
    const rows = [
        [t('Delegation level'), ...sides.map((s, i) => (baseline ? (i ? 'B · ' : 'A · ') : '') + t(modes[s.mode]))],
        [t('Organizational form'), ...sides.map(s => t(forms[s.form].name))],
        [t('External case handling'), ...sides.map(s => t(matters[s.matter].name))],
        ...delegationRows(sides, risksFor).map(([, label, values]) => [t(label), ...values])
    ];
    if (baseline) rows.push([t('Delegation comparison'), 'A → B', t(comparisonSummary(comparison))]);
    if (baseline && comparison.comparable && comparison.changed) {
        for (const role of organizationModels[current.form].roles) {
            const delta = roleChanges(current, role, baseline);
            const duties = key => [key, 'kept'].filter(k => delta[k].length).map(k =>
                t(changes[k]) + labelSeparator() + delta[k].map(id => t(dutyLabels[id])).join(' · ')).join('\n') || t('No assigned steps');
            rows.push([t(role), duties('removed'), duties('added')]);
        }
    }
    return { name: t(baseline ? 'Delegation comparison' : 'Delegation level'), widths: baseline ? [32, 52, 52] : [32, 78], rows };
}

function comparisonMarkup(a, b) {
    const comparison = compareTasks(a, b);
    const { before, after, comparable, changed } = comparison;
    const sides = [before, after];
    const heading = `<h3 id="task-comparison-title">${text('Delegation comparison')}</h3>`;
    const summary = comparisonSummary(comparison);
    const row = (label, values, key) => `<tr data-comparison="${key}"><th scope="row">${text(label)}</th>` +
        `<td>${values[0]}</td><td${comparable && values[0] !== values[1] ? ' class="task-changed"' : ''}>${values[1]}</td></tr>`;
    const headers = sides.map((side, i) => `<th scope="col">${i ? 'B' : 'A'} · ${text(modes[side.mode])}` +
        `<span>${text(forms[side.form].name)} · ${text(matters[side.matter].name)}</span></th>`).join('');
    const rows = delegationRows(sides, riskList).map(([key, label, values]) =>
        row(label, key === 'risks' ? values : values.map(escapeHtml), key));
    const roles = comparable ? organizationModels[b.form].roles.map((role, index) => {
        const delta = roleChanges(b, role, a);
        const duties = Object.entries(changes).filter(([key]) => delta[key].length).map(([key, title]) =>
            `<p class="task-${key}"><b>${text(title)}</b>${labelSeparator()}${delta[key].map(id => text(dutyLabels[id])).join(' · ')}</p>`).join('');
        return duties ? `<div><button type="button" data-locate="${index}">${text(role)} ↗</button>${duties}</div>` : '';
    }).join('') : '';
    return `<div class="task-compare-head">${heading}<button type="button" class="studio-button quiet" id="task-edit">${text('Edit B')} ↑</button></div>
        <p class="task-insight" id="task-insight">${text(summary)}</p>
        ${roles && changed ? `<div class="task-shifts">${roles}</div>` : ''}
        <table aria-labelledby="task-comparison-title"><thead><tr><td></td>${headers}</tr></thead><tbody>${rows.join('')}</tbody></table>`;
}

export function createTaskEditor(renderer, onComparisonChange) {
    const toggle = document.getElementById('task-toggle');
    const panel = document.getElementById('task-editor');
    const paths = document.getElementById('task-paths');
    const comparison = document.getElementById('task-comparison');
    const roleButtons = [...renderer.roles.querySelectorAll('[data-role-index]')];
    const announcement = document.getElementById('bridge-announcement');
    const narrow = matchMedia('(max-width: 520px)');
    let drafts = new Map();
    let confirmNewMatters = false;
    let form, task, history, baseline, originalSelection;
    const sameContext = () => baseline && baseline.form === form && baseline.matter === task.matter;

    function focusControl(target) {
        target.focus({ preventScroll: true });
        const box = target.getBoundingClientRect();
        if (box.top < document.querySelector('.masthead').getBoundingClientRect().bottom + 6 || box.bottom > innerHeight - 6) {
            target.scrollIntoView({ block: 'center', behavior: 'instant' });
        }
    }

    function inspect(key, role, lens) {
        if (panel.hidden || form !== key) return;
        const current = organizationModels[form].roles[role];
        roleButtons.forEach((button, index) => {
            if (index === role) button.setAttribute('aria-describedby', 'task-delta');
            else button.removeAttribute('aria-describedby');
        });
        const field = { structure: 'execute', power: 'owner', collaboration: 'exception' }[lens];
        const display = current || task.assignments[field];
        const delta = roleChanges(task, display, sameContext() ? baseline : undefined);
        const heading = current ? text(current) : text(rights[field]) + labelSeparator() + text(display || 'Unassigned');
        const list = display ? Object.entries(changes).filter(([k]) => delta[k].length).map(([k, title]) =>
            `<div class="task-${k}"><b>${text(title)}</b>${labelSeparator()}${delta[k].map(id => text(dutyLabels[id])).join(' · ')}</div>`).join('') : '';
        paths.querySelector('.task-delta').innerHTML = `<strong>${sameContext() ? 'A → B · ' : ''}${heading}</strong>${list || `<div>${text('No assigned steps')}</div>`}`;
    }

    function mapRoles(steps) {
        return steps.map(({ action, role, field }) => {
            const index = organizationModels[form].roles.indexOf(role);
            const content = `<span>${text(action)}</span><strong>${text(role || 'Unassigned')}</strong>`;
            if (role === 'AI') return `<div class="task-machine">${content}</div>`;
            const link = index === -1 ? `data-fix="${field}"` : `data-locate="${index}"`;
            return `<button type="button" ${link}>${content}</button>`;
        }).join('');
    }

    function orderPaths() {
        if (paths.hidden) return;
        const routes = paths.querySelector('.task-routes');
        const first = routes.querySelector(narrow.matches ? '[aria-current=true]' : '#task-route-standard');
        if (first !== routes.firstElementChild) {
            const focused = routes.contains(document.activeElement) && document.activeElement;
            routes.prepend(first);
            if (focused) focusControl(focused);
        }
    }
    narrow.addEventListener('change', orderPaths);

    function renderPaths(result) {
        const routes = ['standard','exception'].map(key =>
            `<div class="task-route" id="task-route-${key}" role="group" aria-labelledby="task-${key}-label" aria-current="${result.active === key}"><b id="task-${key}-label">${text(key === 'standard' ? 'Standard case' : 'Exception path')}</b>${mapRoles(result[key])}</div>`
        ).join('');
        paths.innerHTML = `<div class="task-routes">${routes}</div><div class="task-delta" id="task-delta"></div><button type="button" id="task-return">${text('Assign responsibilities')} ↓</button>`;
        orderPaths();
        renderer.updateRole();
    }

    function fieldRow(field) {
        const value = task.assignments[field];
        const roles = organizationModels[form].roles;
        const options = roles.map(role => option(role, role, value)).join('');
        return `<div class="task-row"><label for="task-${field}">${text(rights[field])}</label>` +
            `<select id="task-${field}" data-duty="${field}">${option('', 'Unassigned', value)}${options}</select>` +
            (value ? `<button type="button" data-locate="${roles.indexOf(value)}" aria-label="${text('Locate on model')}${labelSeparator()}${text(rights[field])} · ${text(value)}" title="${text('Locate on model')}">↗</button>` : '<span></span>') + '</div>';
    }

    function render(focusId) {
        toggle.textContent = t(panel.hidden ? 'Try delegating to AI' : 'Close AI exercise');
        toggle.setAttribute('aria-expanded', String(!panel.hidden));
        invalidateRuleDrill(panel.hidden ? null : history.current);
        if (panel.hidden) return;
        task = history.current;
        const needsConfirmation = task.pending;
        const result = inspectTask(task);
        const template = matters[task.matter];
        const choices = Object.entries(matters).map(([id, item]) => option(id, item.name, task.matter)).join('');
        const auto = task.mode === 'auto';
        const sameTeam = task.assignments.review && task.assignments.review === task.assignments.execute;
        const open = panel.querySelector('details')?.open;
        const buttons = Object.entries(modes).map(([mode, label]) =>
            `<button type="button" data-mode="${mode}" id="task-mode-${mode}" aria-pressed="${task.mode === mode}">${text(label)}</button>`).join('');
        const issues = result.issues.map(({id,field}, index) => {
            const fix = ['self','independence'].includes(id) ? 'reviewer' : field;
            const reason = `task-issue-${index}`;
            return `<div data-issue="${id}">` + (fix ? `<button type="button" data-fix="${fix}" aria-controls="task-${fix}" aria-describedby="${reason}">${text(rights[field])} ↗</button> ` : '') + `<span id="${reason}">${text(issueLabel({ id, field }))}</span></div>`;
        }).join('');
        const fields = task.escalated ? ['execute','exception','owner'] : ['owner', auto ? 'pause' : 'approve'];
        const owners = fields.map(field =>
            `<button type="button" data-fix="${field}">${text(rights[field])}${labelSeparator()}<b>${text(task.assignments[field] || 'Unassigned')}</b></button>`).join('');
        const reviewer = task.independent && sameTeam ? `<label>${text('Who checks the handler’s work?')}<select id="task-reviewer">` +
            option('unknown', 'Not confirmed', task.reviewer) + option('same', 'Same person', task.reviewer) +
            option('other', 'Different person', task.reviewer) + '</select></label>' : '';
        const tool = (id, label, enabled) => `<button type="button" id="task-${id}" title="${text(label)}" aria-label="${text(label)}" ${enabled ? '' : 'disabled'}><img src="assets/vendor/lucide/rotate-ccw.svg" width="18" height="18" alt=""></button>`;
        panel.innerHTML = `<h3><label for="task-matter">${text('External case handling')}</label></h3>
            <select id="task-matter">${choices}</select>
            <div class="task-history">
                <button type="button" id="task-pin" aria-controls="task-comparison">${text(baseline ? 'Compare A and B' : 'Set this plan as A')}${baseline ? ' ↓' : ''}</button>
                ${tool('undo','Undo delegation change', history.canUndo)}${tool('redo','Redo delegation change', history.canRedo)}
            </div>
            <button type="button" id="task-tools" aria-controls="tools-dialog" aria-haspopup="dialog"><img src="assets/vendor/lucide/archive.svg" width="18" height="18" alt="">${text('Save, share or export')}</button>
            ${baseline ? `<div class="task-baseline"><span>A · ${text(forms[baseline.form].name)} · ${text(matters[baseline.matter].name)} · ${text(modes[baseline.mode])}</span><button type="button" id="task-unpin">${text('Clear comparison')}</button></div>` : ''}
            <div class="task-modes" role="group" aria-label="${text('Delegation level')}">${buttons}</div>
            <p><b>${text('Standard action')}${labelSeparator()}${text(template.action)}</b><br>${text(summaries[task.mode])}</p>
            ${task.escalated ? `<p class="task-handoff"><b>${text(template.event)}</b><br>${text('Human decision required')}${labelSeparator()}${text(template.decision)}</p>` : ''}
            <button type="button" id="task-event" aria-controls="task-paths">${task.escalated ? text('Return to standard case') : text('Simulate exception') + labelSeparator() + text(template.event)}</button>
            <div class="task-owners">${owners}</div>
            <button type="button" id="task-visit">↑ ${text('Locate on model')}</button>
            ${needsConfirmation ? `<button type="button" id="task-confirm">${text('Confirm roles for this form')}</button>` : ''}
            <div class="task-risk" role="group" aria-labelledby="task-risk-state" data-blocked="${result.blocked || needsConfirmation}">
                <strong id="task-risk-state">${text(result.blocked || needsConfirmation ? 'Not ready for release' : result.issues.length ? 'Evidence needed' : 'Review the handoffs')}</strong>
                ${issues || text(task.escalated ? 'Who verifies the remedy?' : 'Who takes over an exception?')}
            </div>
            <div class="task-actions">
                ${auto ? `<button type="button" id="task-absence" ${!task.assignments.pause ? 'disabled' : ''}>${text('Remove pause authority')}</button>` : ''}
                ${task.mode !== 'manual' ? `<button type="button" id="task-quality" aria-pressed="${task.quality === 'failed'}">${text('Simulate failed review')}</button>` : ''}
                ${task.mode !== 'manual' ? `<button type="button" id="task-outage">${escapeHtml(ai('outage'))}</button>` : ''}
                ${auto ? `<button type="button" id="task-drill">${text('Change paths')} · ${escapeHtml(ai('drill'))} →</button>` : ''}
            </div>
            <details ${open ? 'open' : ''}><summary>${text('Assign responsibilities')}</summary>
                ${activeRights(task.mode).map(fieldRow).join('')}
                <label class="task-independent"><input type="checkbox" id="task-independent" ${task.independent ? 'checked' : ''}>${text('Require independent review')}</label>
                ${reviewer}
            </details>
            <div class="task-actions"><button type="button" id="task-reset">${text('Restore original roles')}</button>
            ${sameContext() ? `<button type="button" id="task-restore">${text('Restore B from A')}</button>` : ''}</div>
            <small>${text('Simulation only. No real permissions or automatic saving.')}</small>`;
        renderPaths(result);
        comparison.hidden = !baseline;
        comparison.innerHTML = baseline ? comparisonMarkup(baseline, task) : '';
        onComparisonChange();
        for (const button of panel.querySelectorAll('.task-risk [data-fix]')) {
            const field = document.getElementById(button.getAttribute('aria-controls'));
            const ids = [field.getAttribute('aria-describedby'), button.getAttribute('aria-describedby')];
            field.setAttribute('aria-describedby', ids.filter(Boolean).join(' '));
        }
        const message = [t(forms[form].name), t(template.name), t(modes[task.mode])];
        if (task.escalated) message.push(t(template.decision) + labelSeparator() + t(task.assignments.exception || 'Unassigned'));
        if (needsConfirmation) message.push(t('Confirm roles for this form'));
        if (baseline) message.push(comparison.querySelector('.task-insight').textContent);
        message.push(panel.querySelector('#task-risk-state').textContent);
        for (const issue of result.issues) message.push((issue.field ? t(rights[issue.field]) + labelSeparator() : '') + t(issueLabel(issue)));
        announcement.textContent = message.join(' · ');
        if (!focusId) return;
        const target = document.getElementById(focusId);
        const fallback = { 'task-absence': '.task-risk [data-fix="pause"]', 'task-undo': '#task-redo', 'task-redo': '#task-undo' };
        focusControl(target && !target.disabled ? target : panel.querySelector(fallback[focusId] ?? '.task-modes [aria-pressed=true]'));
    }

    function selectMatter(matter, mode = 'manual') {
        const key = `${form}:${matter}`;
        if (!drafts.has(key)) {
            const draft = createDraft(form, mode, matter);
            draft.pending = confirmNewMatters;
            drafts.set(key, createTaskHistory(draft));
        }
        history = drafts.get(key);
    }

    function showForm(key) {
        const switched = form && key !== form;
        form = key;
        if (!panel.hidden) {
            if (switched) {
                originalSelection = null;
                confirmNewMatters = true;
                for (const draft of drafts.values()) {
                    if (draft.current.form === form) draft.requireConfirmation();
                }
            }
            selectMatter(task?.matter ?? 'service', task?.mode);
        }
        render();
    }

    function close() {
        if (panel.hidden) return;
        panel.hidden = paths.hidden = true;
        renderer.onInspect = null;
        roleButtons.forEach(button => button.removeAttribute('aria-describedby'));
        announcement.textContent = '';
        task = history = baseline = null;
        comparison.hidden = true;
        comparison.replaceChildren();
        drafts = new Map();
        confirmNewMatters = false;
        renderer.selected = originalSelection?.selected ?? null;
        renderer.activeRole = originalSelection?.activeRole ?? null;
        renderer.hovered = null;
        renderer.updateRole();
        panel.replaceChildren();
        paths.replaceChildren();
        render();
        onComparisonChange();
        if (document.activeElement === toggle) focusControl(toggle);
    }

    function open() {
        originalSelection = { selected: renderer.selected, activeRole: renderer.activeRole };
        panel.hidden = paths.hidden = false;
        renderer.onInspect = inspect;
    }

    function snapshot() {
        if (panel.hidden) return null;
        const data = { current: copyTask(task) };
        if (baseline) data.baseline = copyTask(baseline);
        return data;
    }

    function restore(data) {
        open();
        confirmNewMatters = data.current.pending;
        baseline = data.baseline ? copyTask(data.baseline) : null;
        history = createTaskHistory(data.current);
        drafts.set(`${form}:${data.current.matter}`, history);
        render();
    }

    // Session-only: detach all matter histories, including undo and redo. Never serialize them.
    function suspend() {
        if (panel.hidden) return null;
        const saved = { drafts, history, baseline, originalSelection, confirmNewMatters,
            expanded: panel.querySelector('details').open };
        close();
        return () => {
            open();
            ({ drafts, history, baseline, originalSelection, confirmNewMatters } = saved);
            render();
            panel.querySelector('details').open = saved.expanded;
        };
    }

    toggle.addEventListener('click', () => {
        if (!panel.hidden) return close();
        open();
        showForm(form);
        focusControl(toggle);
    });

    function navigate(button) {
        if (button.id === 'task-visit' || button.id === 'task-return') {
            const target = button.id === 'task-visit' ? paths.querySelector('[aria-current=true] button') : panel.querySelector('.task-modes [aria-pressed=true]');
            target.focus({ preventScroll: true });
            target.scrollIntoView({ block: 'center' });
        } else if (button.dataset.locate !== undefined) {
            const role = roleButtons[Number(button.dataset.locate)];
            if (role.getAttribute('aria-pressed') !== 'true') role.click();
            role.focus({ preventScroll: true });
            role.scrollIntoView({ block: 'center' });
        } else if (button.dataset.fix) {
            panel.querySelector('details').open = true;
            const field = document.getElementById(`task-${button.dataset.fix}`);
            field.focus({ preventScroll: true });
            field.scrollIntoView({ block: 'center' });
        }
    }
    paths.addEventListener('click', e => {
        const button = e.target.closest('button');
        if (button) navigate(button);
    });
    comparison.addEventListener('click', e => {
        const button = e.target.closest('button');
        if (button?.id === 'task-edit') {
            const target = panel.querySelector('.task-modes [aria-pressed=true]');
            target.focus({ preventScroll: true });
            target.scrollIntoView({ block: 'center' });
        } else if (button) navigate(button);
    });
    function pin() {
        baseline = copyTask(task);
        render('task-pin');
    }
    function clear() {
        baseline = null;
        render('task-pin');
    }
    panel.addEventListener('click', e => {
        const button = e.target.closest('button');
        if (!button) return;
        if (button.id === 'task-tools') return document.getElementById('scenario-tools').click();
        if (button.id === 'task-drill') return startRuleDrill(task);
        if (button.id === 'task-pin') {
            if (!baseline) return pin();
            comparison.focus({ preventScroll: true });
            comparison.scrollIntoView({ block: 'start' });
            return;
        }
        if (button.id === 'task-unpin') return clear();
        if (button.id === 'task-undo') history.undo();
        else if (button.id === 'task-redo') history.redo();
        else if (button.id === 'task-restore') history.commit({ ...baseline, pending: task.pending || baseline.pending });
        else if (button.id === 'task-reset') history.commit({ ...createDraft(form, 'manual', task.matter), pending: task.pending });
        else {
            const next = copyTask(task);
            if (button.dataset.mode) next.mode = button.dataset.mode;
            else if (button.id === 'task-event') next.escalated = !task.escalated;
            else if (button.id === 'task-absence') next.assignments.pause = '';
            else if (button.id === 'task-outage') next.mode = 'manual';
            else if (button.id === 'task-quality') next.quality = task.quality === 'failed' ? 'unknown' : 'failed';
            else if (button.id === 'task-confirm') next.pending = false;
            else return navigate(button);
            history.commit(next);
        }
        render(button.id);
    });
    panel.addEventListener('change', ({ target }) => {
        const field = target.dataset.duty;
        const next = copyTask(task);
        if (field) {
            next.assignments[field] = target.value;
            if (field === 'review' || field === 'execute') next.reviewer = 'unknown';
        } else if (target.id === 'task-matter') selectMatter(target.value);
        else if (target.id === 'task-independent') next.independent = target.checked;
        else if (target.id === 'task-reviewer') next.reviewer = target.value;
        if (target.id !== 'task-matter') history.commit(next);
        render(target.id);
    });
    return { showForm, close, pin, clear, snapshot, restore, suspend, get active() { return !panel.hidden; }, get pinned() { return Boolean(baseline); } };
}
