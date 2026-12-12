// Shared indices preserve unit identity during a change of coordination model.
const branches = [-1, 0, 1];
const hierarchy = [0, 1, 2].flatMap((i) => [
    [0, i + 1], ...[0, 1, 2].map((j) => [i + 1, 4 + i * 3 + j])
]);

export const organizationModels = {
    personal: {
        roles: ["Chief", "Coordinators", "Operating teams"],
        descriptions: [
            "The chief keeps the whole system in view and makes the decisive calls.",
            "Coordinators arrange daily work and refer major changes to the chief.",
            "Operating teams choose how to carry out the chief’s priorities."
        ],
        positions: [
            [0, 3.55, 0],
            [-3.55, 1.7, 0], [0, 1.7, 0], [3.55, 1.7, 0],
            [-4.6, .48, 1.25], [-1.55, .48, 1.25], [1.55, .48, 1.25], [4.6, .48, 1.25],
            [-2.35, .48, -1.55], [2.35, .48, -1.55]
        ],
        edges: [[0, 1], [0, 2], [0, 3], [1, 4], [1, 5], [2, 6], [2, 8], [3, 7], [3, 9]],
        sizes: [[2.15, .82, 1.6], [1.5, .64, 1.18], [.92, .55, .8]]
    },
    programmed: {
        roles: ["Leadership", "Managers", "Operating teams"],
        descriptions: [
            "Leaders set common standards and targets.",
            "Managers turn standards into routines and resolve exceptions.",
            "Operating teams follow the process and refer exceptions to managers."
        ],
        positions: [
            [0, 3.8, -1.3],
            ...branches.map((i) => [i * 3.1, 2.1, 0]),
            ...branches.flatMap((i) => branches.map((j) => [i * 3.1 + j * .96, .42, 1.45]))
        ],
        edges: hierarchy,
        sizes: [[1.95, .84, 1.42], [1.65, .68, 1.24], [.8, .62, .86]]
    },
    project: {
        roles: ["Project lead", "Team leads", "Specialists"],
        descriptions: [
            "The project lead sets priorities across teams and leaves methods to specialists.",
            "Team leads agree on handoffs and adjust their teams’ schedules.",
            "Specialists work across teams and decide how to solve new problems."
        ],
        positions: [
            [0, 1.25, 0], [-2.4, .8, -.35], [1.2, 1, -1.65], [1.75, .7, 1.45],
            [-4.35, .45, .35], [-3.5, .65, -2.2], [-1.6, .5, 1.7],
            [-1.25, .55, -3], [1.65, .5, -3.7], [3.9, .55, -1.85],
            [.1, .45, 3.6], [3.45, .5, 3], [4.4, .55, .35]
        ],
        edges: [...hierarchy, [1, 7], [2, 5], [2, 12], [3, 6], [4, 5], [4, 6],
            [5, 7], [7, 8], [8, 9], [9, 12], [12, 11], [11, 10], [10, 6], [0, 6], [0, 12]],
        sizes: [[1.45, .56, 1.45], [1.32, .58, 1.32], [1, .46, 1]]
    },
    professional: {
        roles: ["Practice lead", "Peers", "Specialists"],
        descriptions: [
            "The practice lead sets quality standards but leaves individual cases to specialists.",
            "Peers review work against shared standards and recommend corrections.",
            "Specialists own the judgment needed in each client situation."
        ],
        positions: [
            [0, 2.1, 0],
            [-2.85, 1.15, -.55], [0, 1.15, -.55], [2.85, 1.15, -.55],
            [-4.15, .48, 1.1], [-2.05, .52, 1.65], [0, .48, 1.1], [2.05, .52, 1.65], [4.15, .48, 1.1],
            [-2.7, .5, -2], [0, .5, -2.35], [2.7, .5, -2]
        ],
        edges: [[0, 1], [0, 2], [0, 3], [1, 4], [1, 5], [2, 6], [2, 7], [3, 8], [1, 9], [2, 10], [3, 11], [1, 2], [2, 3]],
        sizes: [[1.7, .7, 1.35], [1.35, .62, 1.15], [.88, .52, .78]]
    },
    divisional: {
        roles: ["Headquarters", "Division heads", "Local teams"],
        descriptions: [
            "Headquarters allocates capital and agrees on targets with each division.",
            "Division heads decide how to meet targets in their own markets.",
            "Local teams adapt day-to-day work to their division’s customers."
        ],
        positions: [
            [0, 2.65, -2.5],
            ...branches.map((i) => [i * 3.35, 1.28, i === 0 ? 1.65 : -.45]),
            ...branches.flatMap((i) => branches.map((j) => [i * 3.35 + j * .88, .52, (i === 0 ? 1.65 : -.45) + (j === 0 ? 1.16 : .78)]))
        ],
        edges: hierarchy,
        sizes: [[2, .76, 1.54], [1.62, .68, 1.24], [.73, .55, .8]]
    },
    community: {
        roles: ["Stewards", "Circles", "Contributors"],
        descriptions: [
            "Stewards protect the shared purpose and leave local decisions to circles.",
            "Circles agree on local rules and divide work among members.",
            "Contributors choose tasks and methods within the agreed rules."
        ],
        positions: [
            [0, 2.45, 0],
            [-2.45, 1.1, 1.05], [0, 1.1, -1.45], [2.45, 1.1, 1.05],
            [-4.05, .5, 0], [-2.05, .5, 2.6], [0, .5, 0], [2.05, .5, 2.6], [4.05, .5, 0],
            [-2.05, .5, -2.8], [0, .5, -3.8], [2.05, .5, -2.8]
        ],
        edges: [[0, 1], [0, 2], [0, 3], [1, 4], [1, 5], [1, 6], [2, 6], [2, 9], [2, 10], [3, 6], [3, 7], [3, 8], [6, 7], [7, 11], [9, 10], [10, 11], [4, 5], [8, 7]],
        sizes: [[1.75, .72, 1.38], [1.25, .6, 1.12], [.82, .5, .76]]
    }
};

export function unitRole(index) {
    return index === 0 ? 0 : index < 4 ? 1 : 2;
}
