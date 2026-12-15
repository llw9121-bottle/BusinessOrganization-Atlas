import { createDraft } from './organization-impact.js';
import { exceptionRole } from './ai-pilot.js';

// Teaching scenarios only. No live assignments, scoring or pilot checks are read here.
export const contexts = ['commitment', 'review', 'exception'];
export const arrangements = ['assist', 'joint', 'autonomy'];
export const policies = ['retain', 'central', 'local'];
export const stresses = ['novice', 'departure', 'obsolete'];
export const custody = ['expert', 'shared', 'provider'];
export const caseContexts = {
    unbundled: 'exception', long_tail: 'commitment', multi_sided: 'exception', free: 'commitment', open: 'review'
};
export const canvasContexts = {
    segments: 'commitment', value: 'commitment', relationships: 'commitment', channels: 'commitment',
    activities: 'review', resources: 'review', cost: 'review', partners: 'exception', revenue: 'commitment'
};

export function compareStructure({ form, context, arrangement, policy, outage }) {
    const { execute, approve, rules, review, owner } = createDraft(form).assignments;
    const automatic = arrangement === 'autonomy';
    const decision = context === 'review' ? review : approve;
    const veto = policy === 'retain' ? decision : exceptionRole(form, policy === 'local');
    // Only routine work may run automatically. Exceptions still need a named person.
    const release = automatic ? rules : decision;
    return {
        execute, decision, review, rules, release, veto, owner,
        pause: policy === 'local' ? execute : veto,
        process: `${arrangement}Work`, change: `${arrangement}Shift`,
        risk: `${context}Risk`, question: `${context}Question`,
        disruption: outage ? `${arrangement}Outage` : null
    };
}
