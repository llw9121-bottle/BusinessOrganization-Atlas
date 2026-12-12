import { openCaseModel } from "./bridge-view.js";

export function initCasesView() {
    document.querySelectorAll("[data-case-bridge]").forEach((button) => {
        button.addEventListener("click", () => {
            openCaseModel(button.dataset.caseBridge);
        });
    });
}
