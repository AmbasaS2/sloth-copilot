import { t } from './sloth-i18n.js';
import { getCopilotDataStatus, retryCopilotData, exportCopilotDataDraft } from '../session.js';
export function setupSlothDataControls() {
    const roots = [...document.querySelectorAll('[data-slcp-storage-controls]')];
    const rows = roots.map(root => {
        const row = document.createElement('div');
        row.className = 'slcp-sloth-storage';
        const label = document.createElement('div');
        const retry = document.createElement('button');
        const download = document.createElement('button');
        retry.type = download.type = 'button';
        retry.className = download.className = 'slcp-action-btn menu_button';
        retry.textContent = t('Load or retry data');
        download.textContent = t('Export recovery data');
        retry.addEventListener('click', async () => { try { await retryCopilotData(); } catch (_) {} });
        download.addEventListener('click', () => {
            const data = exportCopilotDataDraft();
            if (!data) return;
            const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], {type:'application/json'}));
            const a = document.createElement('a'); a.href=url; a.download='copilot-sloth-data-recovery.json'; a.click(); URL.revokeObjectURL(url);
        });
        label.className = 'slcp-storage-state-label';
        label.setAttribute('role','status');
        const actions = document.createElement('div'); actions.className = 'slcp-sloth-button-row';
        actions.append(retry, download); row.append(label, actions); root.append(row);
        return {label,retry,download};
    });
    const render = () => {
        const status = getCopilotDataStatus();
        const labels = {unloaded:'Storage: not loaded',loading:'Storage: loading',ready:'Storage: saved',saving:'Storage: saving',unsaved:'Storage: unsaved changes',error:'Storage: load failed'};
        for (const {label,retry,download} of rows) {
            label.textContent = t(labels[status.state] || 'Storage: not loaded');
            retry.hidden = !['error','unloaded','unsaved'].includes(status.state);
            retry.disabled = ['loading','saving'].includes(status.state);
            download.hidden = !status.unsaved || !status.exportable;
            download.disabled = download.hidden;
        }
    };
    document.addEventListener('slcp-data-status', render);
    render();
}
