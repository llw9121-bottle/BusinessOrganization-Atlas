import { showView } from "./navigation.js";
import { openCanvasCalculation } from './canvas-view.js';

export function initAboutView() {
    document.getElementById('about-try-assumption').addEventListener('click', () => {
        openCanvasCalculation('multi_sided', '#calc-subsidy');
    });
    document.querySelectorAll("[data-about-target]").forEach((button) => {
        button.addEventListener("click", () => showView(button.dataset.aboutTarget));
    });
}
