import { previewScenario } from './navigation.js';
import { initCaseComparisons } from './ai-evolution.js';

export function initCasesView() {
    initCaseComparisons();
    document.querySelectorAll("[data-case-bridge]").forEach((button) => {
        button.addEventListener("click", () => {
            previewScenario(button, { source: 'cases', preset: button.dataset.caseBridge });
        });
    });
}
