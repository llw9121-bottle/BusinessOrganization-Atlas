import assert from 'node:assert/strict';
import { organizationModels } from '../js/data/organization-models.js';
import { compareTasks, copyTask, createDraft, createTaskHistory, inspectTask, matters, roleChanges, rights } from '../js/data/organization-impact.js';
import { studioTranslations } from '../js/i18n/studio-translations.js';

const before = JSON.stringify(organizationModels);
assert.deepEqual(Object.keys(matters).sort(), ['change', 'complaint', 'inquiry', 'recovery', 'service']);
for (const locale of Object.values(studioTranslations)) {
    for (const template of Object.values(matters)) {
        for (const term of Object.values(template)) assert.ok(locale[term], term);
    }
}
for (const [form, model] of Object.entries(organizationModels)) {
    const draft = createDraft(form);
    assert.deepEqual(Object.keys(draft.assignments).sort(), Object.keys(rights).sort());
    for (const role of Object.values(draft.assignments)) assert.ok(model.roles.includes(role));
    assert.ok(model.decisionRoles.includes(model.roles.indexOf(draft.assignments.approve)));
    for (const [matter, template] of Object.entries(matters)) {
        for (const mode of ['manual','draft','confirm','auto']) {
            const state = createDraft(form, mode, matter);
            const { standard, exception, active, issues } = inspectTask(state);
            assert.equal(active, 'standard');
            assert.equal(inspectTask({ ...state, escalated: true }).active, 'exception');
            assert.equal(standard[0].role, draft.assignments.execute);
            assert.equal(standard.at(-1).field, 'review');
            assert.equal(standard.at(-2).action, template.action);
            assert.equal(standard.at(-2).role, ['confirm','auto'].includes(mode) ? 'AI' : draft.assignments.execute);
            assert.equal(standard.at(-3).field, mode === 'auto' ? 'rules' : 'approve');
            assert.equal(standard.some(s => s.action === template.decision), false);
            assert.ok(exception.every(s => model.roles.includes(s.role)));
            assert.equal(exception.find(s => s.field === 'exception').action, template.decision);
            assert.equal(exception.find(s => s.field === 'exception').role, draft.assignments.exception);
            if (mode === 'auto') assert.deepEqual(exception.map(s => s.field), ['pause','execute','exception','review','resume']);
            assert.deepEqual(issues.map(i => i.id), mode === 'manual' ? [] : ['unknown']);
        }
    }
    for (const matter of Object.keys(matters)) {
        const a = createDraft(form, 'confirm', matter);
        const b = createDraft(form, 'auto', matter);
        const { before, after, comparable, changed } = compareTasks(a, b);
        assert.ok(comparable && changed);
        assert.deepEqual([before.approvals, after.approvals], [1, 0]);
        assert.equal(after.assignments.deliver, 'AI');
        assert.equal(before.assignments.deliver, 'AI');
        assert.equal(after.assignments.exception, a.assignments.exception);
        assert.equal(compareTasks(a, { ...a, escalated: true }).changed, true);
        assert.equal(compareTasks(a, { ...a, independent: false }).changed, true);
        assert.equal(compareTasks(a, { ...a, assignments: { ...a.assignments, pause: '' } }).changed, false);
        const missing = compareTasks(a, { ...a, assignments: { ...a.assignments, approve: '' } });
        assert.equal(missing.after.approvals, 1);
        assert.ok(missing.after.blocked);
        const history = createTaskHistory(a);
        history.commit(b);
        b.assignments.pause = '';
        assert.ok(history.current.assignments.pause);
        history.commit(b);
        history.commit(a);
        assert.equal(compareTasks(a, history.current).changed, false);
        history.undo();
        assert.equal(history.current.assignments.pause, '');
        history.redo();
        assert.deepEqual(history.current, a);
        history.undo();
        history.commit(createDraft(form, 'manual', matter));
        assert.equal(history.canRedo, false);
        history.undo();
        history.requireConfirmation();
        assert.ok(history.current.pending);
        history.redo();
        assert.ok(history.current.pending);
        history.undo();
        history.undo();
        assert.ok(history.current.pending);
        assert.equal(a.pending, false);
    }
    const delegated = { ...draft, mode: 'auto' };
    assert.ok(roleChanges(delegated, draft.assignments.approve).removed.includes('approve'));
    assert.ok(roleChanges(delegated, draft.assignments.rules).added.includes('rules'));
    assert.ok(roleChanges(delegated, draft.assignments.execute).removed.includes('deliver'));
    for (const field of Object.keys(rights)) {
        const mode = field === 'approve' ? 'draft' : 'auto';
        const missing = inspectTask({ ...draft, mode, assignments: { ...draft.assignments, [field]: '' } });
        assert.ok(missing.issues.some(i => i.field === field), field);
    }
    assert.equal(draft.mode, 'manual');
}
const d = { ...createDraft('programmed'), mode: 'auto' };
assert.equal(compareTasks(d, createDraft('programmed','auto','inquiry')).comparable, false);
assert.equal(compareTasks(d, createDraft('community','auto')).comparable, false);
const custom = copyTask(d);
custom.assignments.owner = 'Leadership';
assert.ok(roleChanges(custom, 'Leadership', d).added.includes('owner'));
assert.ok(roleChanges(custom, 'Leadership', d).kept.includes('rules'));
assert.deepEqual(roleChanges(custom, 'Managers', d).removed, ['owner']);
assert.equal(d.assignments.owner, 'Managers');
d.assignments.review = d.assignments.execute;
const risk = state => inspectTask(state).issues.map(i => i.id);
assert.ok(!risk({ ...d, reviewer: 'other' }).includes('self'));
assert.ok(risk({ ...d, reviewer: 'same' }).includes('self'));
assert.ok(risk({ ...d, reviewer: 'unknown' }).includes('independence'));
assert.ok(!risk({ ...d, reviewer: 'same', independent: false }).includes('self'));
assert.ok(risk({ ...d, quality: 'failed' }).includes('failed'));
const absent = { ...d, assignments: { ...d.assignments, pause: '' } };
assert.equal(risk(absent)[0], 'pause');
assert.equal(inspectTask(absent).blocked, true);
assert.deepEqual(risk({ ...absent, mode: 'draft', reviewer: 'other' }), ['unknown']);
assert.equal(JSON.stringify(organizationModels), before);
console.log('Organization task: six forms, delegation, review independence and responsibility gaps passed.');
