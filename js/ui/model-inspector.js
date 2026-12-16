import { forms } from "../data/forms.js";
import { formLearning } from "../data/learning.js";
import { organizationModels } from "../data/organization-models.js";
import { labelSeparator, sentenceSeparator, t } from "../i18n/i18n.js";
import { OrganizationModelRenderer } from "./organization-model-renderer.js";

export function createInspector(figure) {
    return new OrganizationModelRenderer({
        viewport: figure.querySelector('.model-viewport'),
        tools: figure.querySelector('.model-tools'),
        roles: figure.querySelector('.model-roles'),
        picker: figure.querySelector('select'),
        lenses: figure.querySelector('.model-lenses'),
        caption: figure.querySelector('figcaption')
    });
}

export function renderInspector(modelRenderer, formKey) {
    const form = forms[formKey];
    const modelData = organizationModels[formKey];
    modelRenderer.render(formKey, {
        label: t(form.name),
        canvasLabel: `${t("Interactive organization model")}${labelSeparator()}${t(form.name)}`,
        roles: modelData.roles.map((role) => t(role)),
        description: modelData.descriptions.map((description) => t(description)),
        risks: modelData.risks.map(t),
        overview: t("All nodes"),
        reports: t("Reports to"),
        independent: t("No direct supervisor"),
        partners: t("Works with"),
        risk: t("Management risk"),
        captions: {
            structure: t(formLearning[formKey].diagram),
            power: `${t("Decision makers")}${labelSeparator()}${modelData.decisionRoles.map(i => t(modelData.roles[i])).join(" · ")}${sentenceSeparator()}${t(form.power)}`,
            collaboration: t(modelData.flow),
            'human-ai': t('These example tasks do not change reporting lines or headcount.')
        },
        fallbackCaption: t("2D fallback view")
    });
}
