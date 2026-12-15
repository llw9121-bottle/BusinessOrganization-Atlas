import assert from 'node:assert/strict';
import { bridgeGroups } from '../js/data/bridge.js';
import { matchBridge } from '../js/data/bridge-match.js';
import { createDraft, matters, inspectTask } from '../js/data/organization-impact.js';
import { parseScenario, scenarioLink, readArchive } from '../js/data/scenarios.js';
import { examples } from '../js/data/canvas-math.js';
import { initialAssumptions } from '../js/data/canvas-experiments.js';

const base = 'https://example.org/atlas/?private=1#forms';
let count = 0;
function check(selection, groups) {
    if (groups.length) {
        const [group, ...rest] = groups;
        for (const value of Object.keys(bridgeGroups[group].options)) check({ ...selection, [group]: value }, rest);
        return;
    }
    for (const view of ['primary', 'adjacent']) {
        const snapshot = { selection, view };
        const link = new URL(scenarioLink(base, { ...snapshot, name: 'private', savedScenario: 'private' }));
        assert.equal(link.search, '');
        assert.equal(link.pathname, '/atlas/');
        assert.ok(!link.href.includes('private'));
        assert.deepEqual(parseScenario(link.hash), snapshot);
        const form = matchBridge(selection)[view];
        const current = createDraft(form, ['manual','draft','confirm','auto'][count % 4], Object.keys(matters)[count % 5]);
        current.escalated = Boolean(count % 2);
        const shared = new URL(scenarioLink(base, { ...snapshot, delegation: { current } }, false, true));
        assert.deepEqual(parseScenario(shared.hash), { ...snapshot, delegation: { current } });
        count++;
    }
}
check({}, Object.keys(bridgeGroups));
const valid = '#bridge?customer=mass&value=expertise&economics=recurring&boundary=mixed&view=adjacent';
for (const hash of ['#bridge', '#bridge?view=primary', valid + '&value=expertise', valid + '&extra=1',
    valid.replace('mixed', 'constructor'), valid.replace('mass', '__proto__'), valid.replace('adjacent', 'other')]) {
    assert.equal(parseScenario(hash), null);
}
const item = { ...parseScenario(valid), name: 'A' };
const { primary, adjacent } = matchBridge(item.selection);
const baseline = createDraft(primary);
const current = createDraft(adjacent, 'auto', 'complaint');
current.assignments.pause = '';
current.assignments.approve = '';
current.assignments.review = current.assignments.execute;
current.escalated = true;
current.quality = 'failed';
const delegation = { current, baseline };
const saved = { ...item, delegation };
assert.deepEqual(readArchive(JSON.stringify([saved])), [saved]);
assert.equal(new URL(scenarioLink(base, saved)).hash, valid);
const taskHash = new URL(scenarioLink(base, saved, false, true)).hash;
const restored = parseScenario(taskHash).delegation;
assert.equal(restored.baseline, undefined);
assert.deepEqual(inspectTask(restored.current), inspectTask(current));
assert.equal(restored.current.assignments.approve, createDraft(adjacent).assignments.approve);
const task = JSON.parse(new URLSearchParams(taskHash.split('?')[1]).get('task'));
assert.ok(!('reviewer' in task) && !('approve' in task.duties));
for (const bad of [{ form: primary }, { v: 2 }, { matter: 'constructor' }, { mode: 'other' }, { independent: 1 },
    { pending: true }, { baseline }, { duties: { ...task.duties, pause: 3 } }, { duties: { ...task.duties, approve: 0 } }]) {
    assert.equal(parseScenario(valid + '&task=' + encodeURIComponent(JSON.stringify({ ...task, ...bad }))), null);
}
assert.equal(parseScenario(taskHash + '&task=bad'), null);
assert.equal(parseScenario(taskHash.padEnd(1537, ' ')), null);
const pending = { ...saved, delegation: { current: { ...current, pending: true } } };
assert.deepEqual(readArchive(JSON.stringify([pending])), [pending]);
assert.throws(() => scenarioLink(base, pending, false, true), TypeError);
const corrupt = { ...current, assignments: { ...current.assignments, owner: 'personal name' } };
assert.deepEqual(readArchive(JSON.stringify([{ ...item, delegation: { current: corrupt } }])), [item]);
for (const [key, example] of Object.entries(examples)) {
    const calculation = { key, values: { ...example.values, ...initialAssumptions(key) } };
    const record = { ...item, calculation };
    const combined = new URL(scenarioLink(base, { ...saved, calculation }, true, true));
    assert.deepEqual(parseScenario(combined.hash), { ...parseScenario(valid), calculation, delegation: restored });
    assert.deepEqual(readArchive(JSON.stringify([record])), [record]);
    assert.equal(new URL(scenarioLink(base, record)).hash, valid);
    const link = new URL(scenarioLink(base, record, true));
    assert.deepEqual(parseScenario(link.hash), { ...parseScenario(valid), calculation });
    const prepaid = { ...calculation, values: { ...calculation.values, prepaid: true, days: 73 } };
    const shared = new URL(scenarioLink(base, { ...item, calculation: prepaid }, true));
    assert.equal(parseScenario(shared.hash).calculation.values.days, 0);
    assert.equal(prepaid.values.days, 73);
    const bad = { ...calculation, values: { ...calculation.values, price: -1 } };
    assert.deepEqual(readArchive(JSON.stringify([{ ...item, calculation: bad }])), [item]);
    assert.equal(parseScenario(valid + '&calc=' + encodeURIComponent(JSON.stringify(bad))), null);
}
assert.equal(parseScenario(valid + '&calc=broken'), null);
assert.equal(parseScenario(valid + '&calc=null'), null);
assert.equal(parseScenario(valid + '&calc=%7B%22key%22%3A%22constructor%22%7D'), null);
assert.deepEqual(readArchive(JSON.stringify([item, null, {}, { ...item, view: 'oops' }])), [item]);
assert.deepEqual(readArchive('not-json'), []);
assert.deepEqual(readArchive('{}'), []);
console.log(`${count} share round trips; invalid fragments and archive records checked.`);
