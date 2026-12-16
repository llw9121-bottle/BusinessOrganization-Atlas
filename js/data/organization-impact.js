// Templates describe business boundaries, never the authority to cross them.
export const matters = {
    service: { name: 'Service request', action: 'Reply with service steps', event: 'An earlier deadline is requested', decision: 'Decide the deadline' },
    inquiry: { name: 'Pricing and inquiries', action: 'Quote list price', event: 'An extra discount is requested', decision: 'Decide the discount' },
    change: { name: 'Changes and additions', action: 'Record a change', event: 'The scope expands', decision: 'Approve or reject new scope' },
    complaint: { name: 'Complaints and disputes', action: 'Log a complaint', event: 'Compensation is requested', decision: 'Decide compensation' },
    recovery: { name: 'Incidents and recovery', action: 'Issue a status update', event: 'Recovery checks fail', decision: 'Choose a remedy' }
};

export const delegationModes = { manual: 'Manual', draft: 'AI proposes', confirm: 'AI acts after approval', auto: 'AI acts within rules' };

export const rights = {
    execute: 'Handle the case', approve: 'Approve commitments', rules: 'Set authority limits',
    review: 'Verify outcomes', exception: 'Decide exceptions', pause: 'Pause execution',
    resume: 'Authorize restart', owner: 'Own the outcome'
};

// Front line, case decision, policy, independent review. These are examples,
// not permissions inferred from a node's position in the diagram.
const teams = {
    personal: ['Operating teams', 'Chief', 'Chief', 'Coordinators'],
    programmed: ['Operating teams', 'Managers', 'Leadership', 'Managers'],
    professional: ['Specialists', 'Specialists', 'Practice lead', 'Peers'],
    project: ['Specialists', 'Team leads', 'Project lead', 'Team leads'],
    divisional: ['Local teams', 'Division heads', 'Headquarters', 'Division heads'],
    community: ['Contributors', 'Circles', 'Stewards', 'Circles']
};

export function createDraft(form, mode = 'manual', matter = 'service') {
    const [execute, approve, rules, review] = teams[form];
    return {
        form, mode, matter, pending: false, escalated: false, independent: true, reviewer: 'unknown', quality: 'unknown',
        assignments: { execute, approve, rules, review, exception: approve, pause: approve, resume: rules, owner: approve }
    };
}

export function activeRights(mode) {
    return mode === 'auto' ? ['execute', 'rules', 'review', 'exception', 'pause', 'resume', 'owner']
        : ['execute', 'approve', 'review', 'exception', 'owner'];
}

export function inspectTask({ mode, assignments: a, independent, reviewer, quality, matter, escalated }) {
    const template = matters[matter];
    const auto = mode === 'auto';
    const step = (field, action, role = a[field]) => ({ field, action, role });
    const standard = [step('execute', 'Assess and route')];
    if (auto) {
        standard.push(step('rules', rights.rules), step(null, template.action, 'AI'));
    } else {
        if (mode !== 'manual') standard.push(step(null, 'Propose a plan', 'AI'));
        standard.push(step('execute', mode === 'manual' ? 'Propose a plan' : 'Check the plan'), step('approve', rights.approve));
        standard.push(mode === 'confirm' ? step(null, template.action, 'AI') : step('execute', template.action));
    }
    standard.push(step('review', rights.review));
    const exception = [step('execute', 'Take over'), step('exception', template.decision), step('review', rights.review)];
    if (auto) {
        exception.unshift(step('pause', rights.pause));
        exception.push(step('resume', rights.resume));
    }
    const issues = [];
    for (const field of activeRights(mode)) {
        if (!a[field]) issues.push({ field, id: field === 'pause' ? 'pause' : 'missing' });
    }
    if (independent && a.execute && a.execute === a.review && reviewer !== 'other') {
        issues.push({ field: 'review', id: reviewer === 'same' ? 'self' : 'independence' });
    }
    if (mode !== 'manual' && quality === 'failed') issues.push({ id: 'failed', field: 'review' });
    const blocked = issues.length > 0;
    if (mode !== 'manual' && quality === 'unknown') issues.push({ id: 'unknown' });
    return { standard, exception, active: escalated ? 'exception' : 'standard', issues, blocked };
}

function duties(draft, role) {
    const fields = activeRights(draft.mode).filter(key => draft.assignments[key] === role);
    if (draft.assignments.execute === role) {
        if (draft.mode === 'manual') fields.push('plan');
        if (draft.mode === 'draft' || draft.mode === 'confirm') fields.push('check');
        if (draft.mode === 'manual' || draft.mode === 'draft') fields.push('deliver');
    }
    return fields;
}

export const dutyLabels = { ...rights, plan: 'Propose a plan', check: 'Check the plan', deliver: 'Perform standard action' };

export function roleChanges(draft, role, baseline = createDraft(draft.form, 'manual', draft.matter)) {
    const original = duties(baseline, role);
    const current = duties(draft, role);
    return {
        kept: current.filter(key => original.includes(key)),
        removed: original.filter(key => !current.includes(key)),
        added: current.filter(key => !original.includes(key))
    };
}

// Assignments are the only nested input. Never share them across A, B or history.
export function copyTask(task) {
    return { ...task, assignments: { ...task.assignments } };
}

export function createTaskHistory(initial) {
    const past = [], future = [];
    let current = copyTask(initial);
    return {
        get current() { return current; },
        get canUndo() { return past.length > 0; },
        get canRedo() { return future.length > 0; },
        requireConfirmation() {
            // A previous visit cannot confirm roles for this visit, even via undo.
            for (const snapshot of [current, ...past, ...future]) snapshot.pending = true;
        },
        commit(next) {
            if (JSON.stringify(next) === JSON.stringify(current)) return;
            past.push(current);
            if (past.length > 50) past.shift();
            current = copyTask(next);
            future.length = 0;
        },
        undo() {
            if (!past.length) return;
            future.push(current);
            current = past.pop();
        },
        redo() {
            if (!future.length) return;
            past.push(current);
            current = future.pop();
        }
    };
}

// Count required gates, not filled seats: an unassigned approver still blocks work.
function describeTask(task) {
    const { issues, blocked, standard } = inspectTask(task);
    const assignments = Object.fromEntries(activeRights(task.mode).map(key => [key, task.assignments[key]]));
    const handler = assignments.execute;
    assignments.plan = task.mode === 'manual' ? handler : task.mode === 'auto' ? null : 'AI';
    if (['draft', 'confirm'].includes(task.mode)) assignments.check = handler;
    assignments.deliver = ['manual', 'draft'].includes(task.mode) ? handler : 'AI';
    const reviewer = task.independent && handler && handler === assignments.review ? task.reviewer : null;
    return { form: task.form, matter: task.matter, mode: task.mode, escalated: task.escalated,
        approvals: standard.filter(step => step.field === 'approve').length,
        independent: task.independent, reviewer, assignments, issues, blocked, pending: task.pending };
}

export function compareTasks(a, b) {
    const before = describeTask(a), after = describeTask(b);
    const comparable = a.form === b.form && a.matter === b.matter;
    const changed = JSON.stringify(before) !== JSON.stringify(after);
    return { before, after, comparable, changed };
}
