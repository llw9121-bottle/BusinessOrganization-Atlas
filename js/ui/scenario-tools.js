import { readArchive, scenarioLink } from '../data/scenarios.js';
import { matters } from '../data/organization-impact.js';
import { bridgePresets } from '../data/bridge.js';
import { t } from '../i18n/i18n.js';
import { buildReport, downloadFile, downloadModel, modelTitle } from './scenario-export.js';
import { scenarioWorkbook } from './scenario-workbook.js';

const byId = id => document.getElementById(id);
const stage = document.querySelector('.scenario-stage');
const present = byId('model-present');
const dialog = byId('tools-dialog');
const archiveKey = 'organization-atlas-scenarios-v1';

export function updatePresentationButton() {
    const active = stage.classList.contains('presenting');
    present.title = t(active ? 'Exit presentation' : 'Present fullscreen');
    present.setAttribute('aria-label', present.title);
    present.setAttribute('aria-pressed', String(active));
    present.firstElementChild.hidden = active;
    present.lastElementChild.hidden = !active;
}

function initPresentation() {
    const background = [];
    const details = byId('model-details');
    details.addEventListener('click', () => {
        details.setAttribute('aria-expanded', String(details.getAttribute('aria-expanded') !== 'true'));
    });
    function setActive(active) {
        if (active && !document.fullscreenElement) {
            for (let node = stage; node !== document.body; node = node.parentElement) {
                for (const sibling of node.parentElement.children) {
                    if (sibling === node || sibling.inert) continue;
                    sibling.inert = true;
                    background.push(sibling);
                }
            }
        } else {
            for (const sibling of background.splice(0)) sibling.inert = false;
        }
        details.setAttribute('aria-expanded', 'false');
        stage.classList.toggle('presenting', active);
        updatePresentationButton();
        present.focus({ preventScroll: true });
    }
    present.addEventListener('click', async () => {
        if (document.fullscreenElement === stage) return document.exitFullscreen();
        if (stage.classList.contains('presenting')) return setActive(false);
        try {
            await stage.requestFullscreen();
        } catch {
            // Some browsers and embedded previews only allow an in-page presentation.
            setActive(true);
        }
    });
    document.addEventListener('fullscreenchange', () => setActive(document.fullscreenElement === stage));
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape' && stage.classList.contains('presenting') && !document.fullscreenElement) setActive(false);
    });
    document.addEventListener('atlas:view-change', () => {
        if (stage.closest('[hidden]') && stage.classList.contains('presenting')) {
            if (document.fullscreenElement === stage) document.exitFullscreen();
            setActive(false);
        }
    });
}

function status(id, source, error = false) {
    const message = byId(id);
    message.textContent = t(source);
    message.classList.toggle('is-error', error);
}

function initArchive(snapshot, restore) {
    const name = byId('archive-name');
    const save = byId('archive-save');
    const list = byId('archive-list');
    let records = [];
    function storageError(source) {
        const fallback = snapshot().delegation ? 'Export a report to keep the delegation.' : 'Copy the link to keep this scenario.';
        status('tools-status', [t(source), t(fallback)].join(' '), true);
    }
    function persist(next) {
        try {
            localStorage.setItem(archiveKey, JSON.stringify(next));
        } catch {
            storageError('Could not update local storage.');
            return;
        }
        records = next;
        render();
        status('tools-status', 'Archive updated.');
    }
    function action(label, icon, record, handler) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'tool-icon';
        button.title = t(label);
        button.setAttribute('aria-label', `${t(label)}: ${record.name}`);
        const image = byId(icon).cloneNode();
        image.removeAttribute('id');
        button.append(image);
        button.addEventListener('click', handler);
        return button;
    }
    function render() {
        list.replaceChildren();
        for (const record of records) {
            const row = document.createElement('li');
            const label = document.createElement('span');
            label.textContent = record.calculation ? `${record.name} · ${t('Business assumptions')}` : record.name;
            if (record.delegation) {
                const { current, baseline } = record.delegation;
                label.textContent += ` · ${t(matters[current.matter].name)}${baseline ? ' · A/B' : ''}`;
            }
            row.append(label, action('Restore', 'restore-icon', record, () => {
                dialog.close();
                restore(record);
                document.querySelector(record.delegation ? '#task-matter' : `[data-model-view="${record.view}"]`).focus();
            }), action('Delete', 'delete-icon', record, () => {
                if (!confirm(`${t('Delete saved scenario?')}\n${record.name}`)) return;
                persist(records.filter(item => item !== record));
                save.focus();
            }));
            list.append(row);
        }
    }
    name.addEventListener('input', () => {
        name.removeAttribute('aria-invalid');
        status('tools-status', '');
    });
    save.addEventListener('click', () => {
        const label = name.value.trim();
        if (!label) {
            name.setAttribute('aria-invalid', 'true');
            status('tools-status', 'Enter a scenario name.', true);
            return name.focus();
        }
        persist([{ name: label, ...snapshot() }, ...records]);
    });
    name.addEventListener('keydown', event => {
        if (event.key === 'Enter' && !event.isComposing) save.click();
    });
    function load() {
        try {
            records = readArchive(localStorage.getItem(archiveKey));
            save.disabled = name.disabled = false;
        } catch {
            records = [];
            save.disabled = name.disabled = true;
            storageError('Local storage is unavailable.');
        }
        render();
    }
    window.addEventListener('storage', event => {
        if (dialog.open && (!event.key || event.key === archiveKey)) load();
    });
    return load;
}

export function initScenarioTools(current, restore) {
    initPresentation();
    const link = byId('share-link');
    const share = byId('share-estimate');
    const archive = byId('archive-estimate');
    const shareTask = byId('share-delegation');
    const archiveTask = byId('archive-delegation');
    const reportTask = byId('include-delegation');
    const hasBusinessComparison = () => Boolean(document.querySelector('#scenario-comparison:not([hidden]) .scenario-matrix'));
    const options = () => ({
        compare: byId('include-comparison').checked && hasBusinessComparison(),
        includeNumbers: byId('include-estimate').checked,
        includeDelegation: reportTask.checked
    });
    const refreshOptions = () => {
        const { result, baseline } = current();
        byId('estimate-option').hidden = !(result.calculation || (options().compare && baseline?.calculation));
    };
    const snapshot = (include, withTask) => {
        const { result, view, delegation } = current();
        const data = { selection: result.selection, view };
        if (withTask && delegation) data.delegation = delegation;
        if (include && result.calculation) data.calculation = result.calculation;
        return data;
    };
    const refreshLink = () => {
        try {
            link.value = scenarioLink(location.href, snapshot(share.checked, shareTask.checked), share.checked, shareTask.checked);
            status('share-status', '');
        } catch (error) {
            link.value = '';
            status('share-status', error instanceof RangeError ? 'Link too long. Export a report instead.' : 'Confirm roles for this form before sharing the delegation.', true);
        }
        byId('share-copy').disabled = !link.value;
    };
    share.addEventListener('change', refreshLink);
    shareTask.addEventListener('change', refreshLink);
    byId('include-comparison').addEventListener('change', refreshOptions);
    const loadArchive = initArchive(() => snapshot(archive.checked, archiveTask.checked), restore);
    byId('scenario-tools').addEventListener('click', () => {
        const { result, renderer, delegation } = current();
        dialog.querySelectorAll('.tool-status[role="status"]').forEach(message => status(message.id, ''));
        byId('archive-name').removeAttribute('aria-invalid');
        byId('export-title').textContent = modelTitle(renderer);
        byId('comparison-option').hidden = !hasBusinessComparison();
        for (const field of [shareTask, archiveTask, reportTask]) field.parentElement.hidden = !delegation;
        shareTask.checked = false;
        shareTask.disabled = Boolean(delegation?.current.pending);
        byId('share-pending').hidden = !shareTask.disabled;
        share.parentElement.hidden = archive.parentElement.hidden = !result.calculation;
        share.checked = false;
        refreshLink();
        refreshOptions();
        byId('archive-name').value = `${t(bridgePresets[result.presetKey]?.label || 'Custom scenario')} · ${renderer.content.label}`.slice(0, 80);
        loadArchive();
        archiveTask.disabled = archive.disabled = byId('archive-save').disabled;
        dialog.showModal();
    });
    byId('tools-close').addEventListener('click', () => dialog.close());
    byId('share-copy').addEventListener('click', async () => {
        try {
            await navigator.clipboard.writeText(link.value);
            status('share-status', 'Link copied.');
        } catch {
            link.focus();
            link.select();
            status('share-status', 'Copy the selected link.');
        }
    });
    byId('export-png').addEventListener('click', async () => {
        status('export-status', '');
        try { await downloadModel(current().renderer); }
        catch { status('export-status', 'Image export failed.', true); }
    });
    byId('export-report').addEventListener('click', () => {
        dialog.close();
        window.print();
    });
    byId('export-excel').addEventListener('click', async () => {
        status('export-status', '');
        try { downloadFile(await scenarioWorkbook(current(), options()), 'business-organization.xlsx'); }
        catch { status('export-status', 'Workbook export failed.', true); }
    });
    window.addEventListener('beforeprint', () => {
        if (!byId('view-bridge').hidden) buildReport(current(), options());
    });
    window.addEventListener('afterprint', () => byId('scenario-report').replaceChildren());
}
