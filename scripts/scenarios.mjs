import assert from 'node:assert/strict';
import { bridgeGroups } from '../js/data/bridge.js';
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
for (const [key, example] of Object.entries(examples)) {
    const calculation = { key, values: { ...example.values, ...initialAssumptions(key) } };
    const record = { ...item, calculation };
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
