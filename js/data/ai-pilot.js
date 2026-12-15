import { inspectTask } from './organization-impact.js';
import { organizationModels } from './organization-models.js';

// Illustrative authority, never written into the delegation draft.
const localRoles = { personal: 1, programmed: 2, professional: 2, project: 1, divisional: 1, community: 1 };
export function exceptionRole(form, local) {
    return organizationModels[form].roles[local ? localRoles[form] : 0];
}

export const pilotChecks = ['peer', 'backup', 'practice'];
export const recoverySteps = ['contain', 'recheck', 'restart'];

// Expansion and incident recovery require separate evidence.
export function createPilot(task = null) {
    const checks = new Set();
    let step = task ? 0 : null, decision = null;

    function status() {
        const missing = pilotChecks.filter(item => !checks.has(item));
        const stage = step === null ? null : recoverySteps[step] ?? 'recovered';
        let blocker = null;
        if (stage) {
            const issues = inspectTask(task).issues;
            const gap = issues.find(issue => issue.field && (step > 0 || ['pause','execute'].includes(issue.field)));
            if (task.pending) blocker = 'confirm';
            else if (gap) blocker = ({ failed: 'quality', self: 'reviewer', independence: 'reviewer' })[gap.id] ?? gap.field;
            else if (step > 0 && !task.independent) blocker = 'independent';
        }
        return { task, missing, stage, decision, blocker,
            canAdvance: !blocker && (stage === 'contain' || stage === 'recheck' || (stage === 'restart' && !missing.length)),
            canTrial: !missing.length && !task };
    }

    function check(item, value) {
        if (!pilotChecks.includes(item)) return;
        if (value) checks.add(item);
        else {
            checks.delete(item);
            if (step === recoverySteps.length) step--;
            if (decision === 'limited') decision = null;
        }
    }

    function choose(action) {
        const { stage, canAdvance, canTrial } = status();
        if (action === 'drill' && task?.mode === 'auto') {
            checks.clear();
            step = 0;
            decision = null;
        } else if (action === 'manual' || action === 'advisory') {
            if (stage) {
                checks.clear();
                step = 0;
            }
            decision = action;
        } else if (action === 'limited' && canTrial) decision = action;
        else if (action === stage && canAdvance) {
            step++;
            decision = null;
        }
    }
    return { status, check, choose };
}
