import { createDraft, inspectTask, activeRights } from './organization-impact.js';
import { organizationModels, unitRole } from './organization-models.js';

// Representative units illustrate task paths without changing headcount or reporting lines.
export function humanAIFlow(form, current, outage = false) {
    const live = current?.form === form;
    const task = live ? current : createDraft(form, 'auto');
    const { mode, assignments: roles } = task;
    const model = organizationModels[form];
    const manual = mode === 'manual';
    const interrupted = !manual && outage;
    const takeover = !manual && (interrupted || task.escalated);
    const result = inspectTask(task);
    const gaps = activeRights(mode).filter(field => !roles[field]);
    const conflict = result.issues.some(issue => ['self', 'independence'].includes(issue.id));
    const paths = [];
    const connect = (port, field, type) => {
        const role = model.roles.indexOf(roles[field]);
        if (role < 0) return;
        const units = model.positions.map((_, i) => i).filter(i => unitRole(i) === role)
            .sort((a, b) => model.positions[a][0] - model.positions[b][0]);
        let index = port === 0 ? 0 : port === 2 ? units.length - 1 : Math.floor(units.length / 2);
        if (field === 'review' && roles.review === roles.execute && task.reviewer === 'other' && units.length > 1) {
            index += port === 0 ? 1 : -1;
        }
        paths.push({ port, unit: units[index], field, type });
    };
    if (!manual) {
        for (const port of [0, 2]) {
            connect(port, 'execute', takeover ? 'takeover' : 'delegate');
            if (!interrupted && !conflict) connect(port, 'review', 'review');
        }
        if (mode === 'auto') connect(1, takeover ? 'pause' : 'rules', 'review');
        else if (!takeover) connect(1, 'approve', 'review');
        if (takeover) connect(1, 'exception', 'review');
    }
    return { live, task, paths, gaps, conflict, manual, interrupted, takeover };
}
