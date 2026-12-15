import assert from 'node:assert/strict';
import { createDraft, copyTask, activeRights, matters } from '../js/data/organization-impact.js';
import { organizationModels } from '../js/data/organization-models.js';
import { createPilot, exceptionRole, pilotChecks } from '../js/data/ai-pilot.js';

const expansion = createPilot();
expansion.choose('limited');
assert.equal(expansion.status().decision, null);
pilotChecks.forEach(item => expansion.check(item, true));
expansion.choose('limited');
assert.equal(expansion.status().decision, 'limited');
let pilot;
const state = () => pilot.status();
const checkAll = () => pilotChecks.forEach(item => pilot.check(item, true));
const begin = task => {
    pilot = createPilot(task);
    pilot.choose('restart');
    assert.equal(state().stage, 'contain');
};

for (const [form, { roles }] of Object.entries(organizationModels)) {
    assert.ok(roles.includes(exceptionRole(form, true)));
    assert.notEqual(exceptionRole(form, true), exceptionRole(form, false));
    for (const matter of Object.keys(matters)) {
        const task = createDraft(form, 'auto', matter);
        const original = copyTask(task);
        begin(task);
        pilot.choose('contain');
        pilot.choose('recheck');
        assert.equal(state().stage, 'restart');
        assert.equal(state().decision, null);
        assert.equal(state().canAdvance, false);
        checkAll();
        pilot.choose('restart');
        assert.equal(state().stage, 'recovered');
        pilot.check('peer', false);
        pilot.choose('restart');
        assert.equal(state().stage, 'restart');
        assert.equal(state().decision, null);
        checkAll();
        pilot.choose('manual');
        assert.equal(state().missing.length, 3);
        pilot.choose('contain');
        pilot.choose('recheck');
        assert.equal(state().canAdvance, false);
        checkAll();
        pilot.choose('drill');
        assert.equal(state().missing.length, 3);
        assert.equal(state().stage, 'contain');
        assert.deepEqual(task, original);
        for (const field of activeRights('auto')) {
            const draft = copyTask(task);
            draft.assignments[field] = '';
            begin(draft);
            pilot.choose('contain');
            assert.equal(state().blocker, field);
            assert.equal(state().canAdvance, false);
        }
    }
}
const base = createDraft('divisional','auto');
for (const [blocker, patch] of [['confirm',{pending:true}], ['quality',{quality:'failed'}], ['independent',{independent:false}],
    ['reviewer',{assignments:{...base.assignments,review:base.assignments.execute},reviewer:'same'}]]) {
    begin({...base,...patch});
    pilot.choose('contain');
    assert.equal(state().stage, blocker === 'confirm' ? 'contain' : 'recheck');
    assert.equal(state().blocker, blocker);
    pilot.choose('limited');
    assert.equal(state().decision, null);
    pilot.choose('manual');
    assert.equal(state().decision, 'manual');
}
assert.equal(expansion.status().decision, 'limited');
expansion.check('peer', false);
assert.equal(expansion.status().decision, null);
console.log('Pilot: six forms, five matters, missing rights, review, restart and invalidation passed.');
