// Shared indices preserve unit identity during a change of coordination model.
const branches = [-1, 0, 1];
// Lay out the default elevation first; retain real height for side views.
function at(x, elevation, height = .65) {
    return [x, height, (.8 * (height - 1.5) - elevation) / .6];
}

export function projectUnit([x, y, z]) {
    return [x, .8 * (y - 1.5) - .6 * z];
}

function ring(order, radius) {
    return order.map(i => {
        const angle = Math.PI * 2 * i / order.length;
        return at(radius * Math.sin(angle), 2.85 * Math.cos(angle), 1);
    });
}
const hierarchy = [0, 1, 2].flatMap((i) => [
    [0, i + 1], ...[0, 1, 2].map((j) => [i + 1, 4 + i * 3 + j])
]);
const spokes = Array.from({length: 9}, (_, i) => [0, i + 1]);

export const organizationModels = {
    personal: {
        decisionRoles: [0],
        exchanges: [[4,5], [6,7], [8,9]],
        flow: "Teams share updates locally. The chief resolves conflicts between groups.",
        reporting: spokes,
        risks: ["Decisions stall when the chief is away.", "Too many issues reach the chief.", "Teams may wait for approval to act."],
        roles: ["Chief", "Coordinators", "Operating teams"],
        descriptions: [
            "The chief keeps the whole system in view and makes the decisive calls.",
            "Coordinators arrange daily work and refer major changes to the chief.",
            "Operating teams choose how to carry out the chief’s priorities."
        ],
        positions: [at(0, 0, 2.4), ...ring([0,3,6,1,2,4,5,7,8], 4.2)],
        edges: spokes,
        sizes: [[2.15, .82, 1.6], [1.5, .64, 1.18], [.92, .55, .8]]
    },
    programmed: {
        decisionRoles: [0,1],
        exchanges: [[1,2], [2,3]],
        flow: "Teams flag exceptions. Managers compare them and align procedures across teams.",
        reporting: hierarchy,
        risks: ["Rigid targets discourage experiments.", "Exceptions can pile up.", "Rules can override customer needs."],
        roles: ["Leadership", "Managers", "Operating teams"],
        descriptions: [
            "Leaders set common standards and targets.",
            "Managers turn standards into routines and resolve exceptions.",
            "Operating teams follow the process and refer exceptions to managers."
        ],
        positions: [
            at(0, 2.35, 4),
            ...branches.map(i => at(i * 3.36, 0, 2.2)),
            ...branches.flatMap(i => branches.map(j => at(i * 3.36 + j * 1.12, -2.35)))
        ],
        edges: hierarchy,
        sizes: [[1.95, .84, 1.42], [1.65, .68, 1.24], [.8, .62, .86]]
    },
    project: {
        decisionRoles: [1,2],
        exchanges: [],
        flow: "Specialists share findings across projects and negotiate handoffs with team leads.",
        reporting: hierarchy,
        risks: ["Competing priorities split resources.", "Unclear handoffs delay delivery.", "Multiple teams may claim the same expert."],
        roles: ["Project lead", "Team leads", "Specialists"],
        descriptions: [
            "The project lead sets priorities across teams and leaves methods to specialists.",
            "Team leads agree on handoffs and adjust their teams’ schedules.",
            "Specialists work across teams and decide how to solve new problems."
        ],
        positions: [
            at(0, 0, 1.35), at(-2.35, .35, 1), at(.65, 1.75, 1), at(2, -1, 1),
            at(-4.6, -.3), at(-3.5, 2.2), at(-2.25, -2.15), at(-1.15, 3), at(2.15, 2.85),
            at(4.2, 1.6), at(.15, -2.95), at(3.45, -2.6), at(4.65, -.65)
        ],
        edges: [...hierarchy, [1, 7], [2, 5], [2, 12], [3, 6], [4, 5], [4, 6],
            [5, 7], [7, 8], [8, 9], [9, 12], [12, 11], [11, 10], [10, 6], [0, 6], [0, 12]],
        sizes: [[1.15, .54, 1], [1.1, .56, .95], [.84, .46, .8]]
    },
    professional: {
        decisionRoles: [2],
        exchanges: [[5,6], [7,8]],
        flow: "Specialists consult one another on difficult cases. Peers share review findings.",
        reporting: [],
        risks: ["Standards may lag behind practice.", "Peer review can reinforce bias.", "Experts may miss issues outside their field."],
        roles: ["Practice lead", "Peers", "Specialists"],
        descriptions: [
            "The practice lead sets quality standards but leaves individual cases to specialists.",
            "Peers review work against shared standards and recommend corrections.",
            "Specialists own the judgment needed in each client situation."
        ],
        positions: [
            at(0, 2.5, 1.6), ...branches.map(i => at(i * 3.6, .65, 1.25)),
            ...branches.flatMap(i => [-.78, .78].map(j => at(i * 3.6 + j, -1.7, 1.2)))
        ],
        edges: [[0, 2], [1, 2], [2, 3], [1, 4], [1, 5], [2, 6], [2, 7], [3, 8], [3, 9]],
        sizes: [[1.1, .46, .9], [1.35, .55, 1], [1.28, 1.35, 1.2]]
    },
    divisional: {
        decisionRoles: [1],
        exchanges: [[1,2], [2,3]],
        flow: "Division heads share market signals with one another and report results to headquarters.",
        reporting: hierarchy,
        risks: ["Uniform targets can hide differences between markets.", "Divisions may compete for shared resources.", "Local solutions may duplicate work."],
        roles: ["Headquarters", "Division heads", "Local teams"],
        descriptions: [
            "Headquarters sets strategy, allocates capital and agrees on targets. Divisions run daily operations.",
            "Division heads decide how to meet targets in their own markets.",
            "Local teams adapt day-to-day work to their division’s customers."
        ],
        positions: [
            at(0, 2.55, 3), ...branches.map(i => at(i * 3.85, i ? .8 : -1.1, 1.6)),
            ...branches.flatMap(i => branches.map(j => at(i * 3.85 + j, (i ? -.55 : -2.45) - (j ? 0 : .55))))
        ],
        edges: hierarchy,
        sizes: [[2, .76, 1.54], [1.62, .68, 1.24], [.73, .55, .8]]
    },
    community: {
        decisionRoles: [0,1,2],
        exchanges: [],
        flow: "Contributors pass proposals between circles. Members agree on changes together.",
        reporting: [],
        risks: ["A shared mission can silence dissent.", "Consensus can delay action.", "Voluntary tasks may go unclaimed."],
        roles: ["Stewards", "Circles", "Contributors"],
        descriptions: [
            "Stewards protect the shared purpose and leave local decisions to circles.",
            "Circles agree on local rules and divide work among members.",
            "Contributors choose tasks and methods within the agreed rules."
        ],
        positions: ring([0,3,6,9,1,2,4,5,7,8,10,11], 4.35),
        edges: [[0,4],[4,5],[5,1],[1,6],[6,7],[7,2],[2,8],[8,9],[9,3],[3,10],[10,11],[11,0]],
        sizes: [[1.1, .6, 1], [1.1, .6, 1], [1.1, .6, 1]]
    }
};

export function unitRole(index) {
    return index === 0 ? 0 : index < 4 ? 1 : 2;
}

// Reporting is directed; collaboration is symmetric. Layout alone is not a change.
function relationship(model, [a,b]) {
    if (model.reporting.some(([x,y]) => x === a && y === b)) return `report:${a}:${b}`;
    return `peer:${Math.min(a,b)}:${Math.max(a,b)}`;
}

export function modelDelta(model, other) {
    const changed = [], exclusive = [];
    const supervisor = (m, i) => m.reporting.find(([,report]) => report === i)?.[0];
    model.positions.forEach((_, i) => {
        const role = unitRole(i);
        if (!other.positions[i]) exclusive.push(i);
        else if (model.roles[role] !== other.roles[role] || supervisor(model, i) !== supervisor(other, i) ||
            model.decisionRoles.includes(role) !== other.decisionRoles.includes(role)) changed.push(i);
    });
    const existing = new Set([...other.edges, ...other.exchanges].map(edge => relationship(other, edge)));
    const links = [...model.edges, ...model.exchanges].filter(edge => !existing.has(relationship(model, edge)));
    return { changed, exclusive, links };
}
