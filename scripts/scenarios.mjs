import assert from 'node:assert/strict';
import { bridgeGroups } from '../js/data/bridge.js';
import { parseScenario, scenarioLink, readArchive } from '../js/data/scenarios.js';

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
assert.deepEqual(readArchive(JSON.stringify([item, null, {}, { ...item, view: 'oops' }])), [item]);
assert.deepEqual(readArchive('not-json'), []);
assert.deepEqual(readArchive('{}'), []);
console.log(`${count} share round trips; invalid fragments and archive records checked.`);
