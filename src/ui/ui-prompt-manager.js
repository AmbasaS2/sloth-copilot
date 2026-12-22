import { copilotNoticeFormat } from "../utils/sloth-i18n.js";
import { t as auditLabel } from '../utils/sloth-i18n.js';
import { t as uiText } from '../utils/sloth-i18n.js';
import { icon, actionAppearance, decorateAction } from './ui-icons.js';
import { openTextDiffModal } from '../utils/util-diff.js';
import { isImportedPromptSourceCurrent } from '../api.js';
import { readNativePromptProfile, writeNativePromptText, writeNativePromptSettings, writeNativePromptOrder, readNativePromptOrder } from '../features/feature-native-prompts.js';
import { toggle } from './ui-expansion.js';
import { enhancePromptEditor, attachPromptDrag } from './ui-prompt-editor.js';
import { beginManualJournalChange, finishManualJournalChange } from '../features/feature-journal-history.js';
import {
    getCurrentSession, getChatBucket, isActiveSessionReady, getEffectiveSettings, getSettings, saveSettings, setSessionOverride, getCurrentSessionFileId, undoSessionPromptProposal,
    getSessionRecoveryStatus, retryUncertainSessionSave, getUncertainSessionDraft, readPendingLinkSource,
    openUncertainServerSession, copyRecoverySession, forgetMissingSessionLink, retryPendingChatLink,
    attachExistingSessionFile, getChatStorageIdentity, getSessionActivationToken, getSessionRecoveryArchives,
    getSessionRecoveryArchiveDraft, abandonSessionRecoveryArchive, sessionLoadMessage,
} from '../session.js';
import { showCustomDialog, copyText } from '../utils/util-dom.js';
import { closeSettingsPanel } from './ui-settings.js';
import { bringWindowToFront } from './ui-window.js';

const byId = id => document.getElementById(id);
let selectedId = null;
let editor = null;

function element(tag, text, className) {
    const el = document.createElement(tag);
    if (text !== undefined) el.textContent = text;
    if (className) el.className = className;
    return el;
}

function localizedButton(text, action) { return button(text,action,true); }
function button(text, action, localize = false) {
    const el = element('button', localize ? uiText(text) : text, 'slcp-action-btn');
    const appearance=actionAppearance(text);if(appearance)decorateAction(el,appearance[1],appearance[2]);
    el.type = 'button';
    el.addEventListener('click', action);
    return el;
}

export async function undoPromptProposalFromJournal(session, proposalId) {
    const proposal = session?.promptProposalEvents?.filter(event => event?.id === proposalId).at(-1);
    if (proposal?.targetKind !== 'host') return undoSessionPromptProposal(session, proposalId);
    const isCurrent = event => isImportedPromptSourceCurrent(getEffectiveSettings(session), event);
    if (!isCurrent(proposal)) return { status: 'conflict' };
    return undoSessionPromptProposal(session, proposalId, isCurrent);
}

/** File-level recovery remains available even when its original proposal session is deleted. */
export function buildStorageRecoveryRow() {
    const fileId = getCurrentSessionFileId();
    const recovery = getSessionRecoveryStatus(fileId);
    if (!fileId || !recovery) return null;
    const row = element('div', undefined, 'slcp-pm-row slcp-storage-card slcp-storage-card-warn');
    const loadFailure = recovery.status.startsWith('load-');
    const note = element('div', uiText(recovery.deletedConfirmed
        ? 'The old session file was deleted. Its RAM-only draft can be exported before starting fresh; it may be lost on reload or tab close.'
        : recovery.status === 'load-capacity'
            ? 'Recovery storage is full. This chat is blocked before creating a new session. Export or explicitly abandon an archived recovery draft, then retry.'
        : loadFailure
        ? 'The session file could not be loaded safely. Its original link is preserved; retry when storage is available. Any unsaved RAM-only draft may be lost on reload or tab close.'
        : recovery.status === 'reset-unconfirmed'
        ? 'Session deletion could not be confirmed. Saving is paused; export the RAM-only draft before reload or tab close, when it may be lost, and retry Clear All.'
        : recovery.status === 'conflict'
            ? 'The saved session differs from the local RAM-only draft. Export it before opening the server version, reload or tab close, when it may be lost.'
            : 'Session changes are not confirmed on the server. Retry or export the RAM-only draft before reload or tab close, when it may be lost.'), 'slcp-storage-card-note');
    const identity = getChatStorageIdentity(), activation = getSessionActivationToken();
    const sameActivation = () => getSessionActivationToken() === activation;
    const sameChatOwner = () => JSON.stringify(JSON.parse(getChatStorageIdentity()).slice(0, 3)) === JSON.stringify(JSON.parse(identity).slice(0, 3));
    const current = () => sameActivation() && getChatStorageIdentity() === identity && getCurrentSessionFileId() === fileId &&
        (loadFailure || recovery.status === 'link-unconfirmed' || isActiveSessionReady());
    const refreshView = async (valid = sameActivation) => {
        const [chat, app] = await Promise.all([import('./ui-chat.js'), import('../index.js')]);
        if (!valid() || !isActiveSessionReady()) return;
        chat.renderSession?.(getCurrentSession()); app.refreshSessionDropdown?.(); refreshSessionStorage();
    };
    const refreshCommittedBinding = async result => {
        const expected = result?.activationToken || activation;
        const expectedFileId = result?.bodyInstalled === true && result.fileId ? result.fileId : fileId;
        const valid = () => sameChatOwner() && getCurrentSessionFileId() === expectedFileId && getSessionActivationToken() === expected;
        if (valid()) await refreshView(valid);
    };
    if (recovery.status === 'link-unconfirmed') note.textContent = uiText('The file was saved. Retry reuses it and checks the on-disk chat header; the link stays unconfirmed until that exact header pointer is observed. A later ordinary SillyTavern save may persist the in-memory pointer. An unacknowledged RAM-only draft may be lost on reload or tab close.');
    if (recovery.status === 'link-unconfirmed') row.append(localizedButton('Retry chat link', async () => {
        if (!current()) return;
        const result = await retryPendingChatLink();
        if (result.status === 'link-unconfirmed' || result.status === 'confirmed') await refreshCommittedBinding(result);
        else if (result.status !== 'stale' && current()) note.textContent = uiText('The saved file could not be safely linked. Its original file remains unchanged.');
    }));
    if (recovery.status === 'load-ownerless') note.textContent = uiText('Session storage from an older or different Copilot build was found; ownership cannot be verified. Use Copy into this chat to open it here, or export it. The original is kept.');
    if (recovery.status === 'load-copy') note.textContent = uiText('This branch still points to its parent session. The parent is read-only here. Search for an existing branch file below, or explicitly create a new branch copy.');
    if (['load-missing','load-unavailable','load-corrupt','load-conflict'].includes(recovery.status)) note.textContent = uiText(sessionLoadMessage(recovery.status));
    row.append(note);
    if (recovery.status === 'load-ownerless') row.append(localizedButton('Copy into this chat', async () => {
        if (!current()) return;
        const result = await copyRecoverySession(fileId);
        if (result.bodyInstalled === true && result.fileId === getCurrentSessionFileId() && sameChatOwner() &&
            getSessionActivationToken() === result.activationToken) await refreshCommittedBinding(result);
        else note.textContent = uiText('Copy was not confirmed. Retry to use the same destination.');
    }));
    if (recovery.status === 'load-copy') row.append(localizedButton(recovery.knownCopy ? 'Retry known branch copy' : 'Create new branch copy', async () => {
        if (!current()) return;
        const ok = await showCustomDialog({ type: 'confirm', title: 'Create a new branch copy?',
            message: 'Search for an existing branch session first. The file list may be incomplete, so another copy may already exist. Create a new copy from the parent session?' });
        if (!ok || !current()) return;
        const result = await copyRecoverySession(fileId);
        if (result.bodyInstalled === true && result.fileId === getCurrentSessionFileId() && sameChatOwner() &&
            getSessionActivationToken() === result.activationToken) await refreshCommittedBinding(result);
        else if (current()) note.textContent = uiText('Copy was not confirmed. Retry to use the same destination file.');
    }));
    if (!['reset-unconfirmed', 'link-unconfirmed', 'load-copy'].includes(recovery.status)) row.append(localizedButton(loadFailure ? 'Retry session load' : 'Retry session save check', async () => {
        if (!current()) return;
        const result = await retryUncertainSessionSave(fileId);
        if (result.bodyInstalled === true && sameChatOwner() && !!result.fileId && result.fileId === getCurrentSessionFileId())
            await refreshCommittedBinding(result);
        else if (current()) refreshSessionStorage();
    }));
    if (loadFailure && recovery.status !== 'load-capacity') row.append(localizedButton(recovery.deletedConfirmed ? 'Start fresh after confirmed deletion' : 'Detach link and start fresh', async () => {
        if (!current()) return;
        const ok = await showCustomDialog({ type: 'confirm', title: recovery.deletedConfirmed ? 'Start a fresh session?' : 'Detach link and start fresh?',
            message: recovery.deletedConfirmed ? 'The old file was deleted. Export the RAM-only draft first if needed, then start a fresh session?' : 'Unlink the old session file from this chat and start a fresh empty session? Any existing file on disk is kept and will NOT be deleted.' });
        if (!ok || !current()) return;
        const result = await forgetMissingSessionLink(fileId, { forceDetach: true });
        if ((result.status === 'cleared' || result.status === 'cleared-unconfirmed') && sameChatOwner()) {
            const expected = getSessionActivationToken();
            await refreshView(() => sameChatOwner() && getSessionActivationToken() === expected && getCurrentSessionFileId() === result.fileId);
        }
        else if (result.status === 'archive-full' && sameChatOwner() && current()) note.textContent = uiText('The recovery archive is full. Export or explicitly abandon an older archived draft, then retry Start fresh. This chat remains linked and write-blocked.');
        else if (sameChatOwner() && current()) note.textContent = uiText('Could not detach the link because the chat state changed. Please retry.');
    }));
    row.append(localizedButton('Export session recovery draft', async () => {
        if (!current()) return;
        const local = getUncertainSessionDraft(fileId) || await readPendingLinkSource(fileId);
        if (!current()) return;
        if (!local) { note.textContent = uiText('The source file could not be read safely. Retry when storage is available.'); return; }
        const url = URL.createObjectURL(new Blob([JSON.stringify(local, null, 2)], { type: 'application/json' }));
        const link = document.createElement('a'); link.href = url; link.download = fileId; link.click();
        setTimeout(() => URL.revokeObjectURL(url), 0);
    }));
    if (recovery.status === 'conflict') row.append(localizedButton('Open server session version', async () => {
        if (!current()) return;
        if (await openUncertainServerSession(fileId)) {
            const expected = getSessionActivationToken();
            await refreshView(() => sameChatOwner() && getSessionActivationToken() === expected && getCurrentSessionFileId() === fileId);
        }
        else note.textContent = uiText('Could not open the server version. Retry the save check.');
    }));
    return row;
}

/** An opt-in, incomplete loose-file scan; selecting a candidate performs the strict check. */
export function buildFileSearchRow() {
    const identity = getChatStorageIdentity(), activation = getSessionActivationToken();
    const parts = JSON.parse(identity);
    if (!parts[2]) return null;
    const current = () => getSessionActivationToken() === activation && getChatStorageIdentity() === identity;
    const row = element('div', undefined, 'slcp-pm-row slcp-storage-search');
    const status = element('div', uiText('Reconnect an older session file to this chat. Scanning may omit some files; choose a candidate below or paste its exact file ID to verify ownership.'), 'slcp-storage-search-status');
    const input = element('input', undefined, 'slcp-sp-input slcp-storage-search-input'); input.placeholder = 'sloth_copilot_sess_…json (exact file ID)';
    const list = element('div', undefined, 'slcp-storage-candidates');
    const choose = async fileId => {
        if (!current()) return;
        const result = await attachExistingSessionFile(fileId);
        if (result.status !== 'link-unconfirmed') { if (current()) status.textContent = uiText('File not attached: it was unavailable, belongs to another chat, or the current session is not empty.'); return; }
        const after = getSessionActivationToken();
        const [chat, app] = await Promise.all([import('./ui-chat.js'), import('../index.js')]);
        if (after !== getSessionActivationToken() || getCurrentSessionFileId() !== result.fileId) return;
        chat.renderSession?.(getCurrentSession()); app.refreshSessionDropdown?.(); refreshSessionStorage();
    };
    row.append(status, input, localizedButton('Verify and attach exact file', () => choose(input.value.trim())), localizedButton('Scan loose files', async () => {
        if (!current()) return;
        status.textContent = uiText('Scanning loose files…');
        try {
            const { discoverSessionFileCandidates } = await import('../features/feature-storage-cleanup.js');
            const candidates = await discoverSessionFileCandidates();
            if (!current()) return;
            list.replaceChildren(...candidates.map(id => button(id, () => choose(id))));
            status.textContent = candidates.length ? `Found ${candidates.length} candidate file${candidates.length === 1 ? '' : 's'}. Click one to verify its owner and chat (the scan may omit files).` : 'No candidates found in this scan; files may have been omitted.';
        } catch (_) { if (current()) status.textContent = uiText('Scan unavailable; files may have been omitted. You can enter an exact file ID.'); }
    }), list);
    return row;
}

export function buildRecoveryArchiveRows() {
    return getSessionRecoveryArchives().map(archive => {
        const row = element('div', undefined, 'slcp-pm-row slcp-storage-card slcp-storage-card-archive');
        const note = element('div', `RAM recovery draft for ${archive.fileId}. This draft lives in memory only and may be lost on reload or tab close.`, 'slcp-storage-card-note');
        row.append(note, localizedButton('Export archived recovery draft', () => {
            const draft = getSessionRecoveryArchiveDraft(archive.key, archive.revision);
            if (!draft) { note.textContent = uiText('This recovery draft is no longer available for the current owner and chat.'); return; }
            const url = URL.createObjectURL(new Blob([JSON.stringify(draft, null, 2)], { type: 'application/json' }));
            const link = document.createElement('a'); link.href = url; link.download = archive.fileId; link.click();
            setTimeout(() => URL.revokeObjectURL(url), 0);
        }));
        row.append(localizedButton('Abandon archived recovery draft', async () => {
            const ok = await showCustomDialog({ type: 'confirm', title: 'Abandon this recovery draft?',
                message: copilotNoticeFormat("This removes the RAM-only recovery copy for {0}. Export it first if you may need it.", (archive.fileId)) });
            if (!ok) return;
            if (abandonSessionRecoveryArchive(archive.key, archive.revision)) refreshSessionStorage();
            else note.textContent = uiText('This archived draft changed or belongs to another chat; it was not abandoned.');
        }));
        return row;
    });
}

function buildStorageOverviewSection(fileId, recovery, archiveCount) {
    const bucket = getChatBucket();
    const sessions = Array.isArray(bucket?.sessions) ? bucket.sessions : [];
    const totalMessages = sessions.reduce((sum, s) => sum + (Array.isArray(s?.messages) ? s.messages.length : 0), 0);
    const activeSess = sessions.find(s => s.id === bucket?.activeSessionId);
    const hasIssue = Boolean(recovery || archiveCount > 0);
    const stateTone = hasIssue ? 'warn' : fileId ? 'ok' : 'idle';
    const stateLabel = uiText(hasIssue ? 'Attention needed' : fileId ? 'Synced & healthy' : 'Waiting for first message');

    const wrap = element('div', undefined, 'slcp-storage-overview');

    const intro = element('div', undefined, 'slcp-storage-intro');
    const introTitle = element('div', uiText('What are session files?'), 'slcp-storage-intro-title');
    const introText = element(
        'p',
        uiText('Each SillyTavern chat stores its Copilot conversations, branches, and per-session overrides in a dedicated JSON file inside SillyTavern’s user/files folder. Normally this works automatically — use this window to inspect your linked file, recover unsaved drafts after a network hiccup, or reconnect a file after branching or restoring backups.'),
        'slcp-storage-intro-desc'
    );
    intro.append(introTitle, introText);

    const statusCard = element('div', undefined, 'slcp-storage-status-card');
    const statusHead = element('div', undefined, 'slcp-storage-status-head');
    statusHead.append(
        element('span', uiText('Current chat storage'), 'slcp-storage-status-title'),
        element('span', stateLabel, `slcp-storage-pill slcp-storage-pill-${stateTone}`)
    );

    const fileRow = element('div', undefined, 'slcp-storage-file-row');
    const fileLabel = element('span', uiText('Linked file'), 'slcp-storage-meta-label');
    const fileCode = element('code', fileId || uiText('Not created yet (saves automatically on first message)'), 'slcp-storage-file-id');
    fileRow.append(fileLabel, fileCode);
    if (fileId) {
        const copyBtn = element('button', uiText('Copy ID'), 'slcp-action-btn slcp-storage-copy-btn');
        copyBtn.type = 'button';
        copyBtn.title = uiText('Copy exact session file ID');
        copyBtn.addEventListener('click', async () => {
            try { await copyText?.(fileId); } catch (_) { navigator.clipboard?.writeText?.(fileId); }
            copyBtn.textContent = uiText('Copied');
            setTimeout(() => { copyBtn.textContent = uiText('Copy ID'); }, 1400);
        });
        fileRow.append(copyBtn);
    }

    const stats = element('div', undefined, 'slcp-storage-stats');
    const statItem = (label, value) => {
        const box = element('div', undefined, 'slcp-storage-stat');
        box.append(element('span', label, 'slcp-storage-meta-label'), element('strong', String(value), 'slcp-storage-stat-val'));
        return box;
    };
    stats.append(
        statItem(uiText('Sessions'), recovery?.status.startsWith('load-') ? '—' : sessions.length),
        statItem(uiText('Messages'), recovery?.status.startsWith('load-') ? '—' : totalMessages),
        statItem(uiText('Active session'), recovery?.status.startsWith('load-') ? '—' : activeSess?.name || uiText('None'))
    );

    statusCard.append(statusHead, fileRow, stats);
    wrap.append(intro, statusCard);
    return wrap;
}

export function openSessionStorageModal() {
    const modal = byId('slcp-storage-modal');
    if (!modal) return;
    byId('slcp-sess-panel')?.classList.remove('open');
    byId('slcp-sess-trigger')?.classList.remove('open');
    modal.style.display = 'flex';
    bringWindowToFront(modal);
    refreshSessionStorage();
    byId('slcp-storage-close')?.focus();
}

function refreshSessionStorage() {
    const pane = byId('slcp-storage-modal');
    if (!pane || pane.style.display === 'none') return;
    const fileId = getCurrentSessionFileId();
    const recovery = buildStorageRecoveryRow();
    const archives = buildRecoveryArchiveRows();
    const search = buildFileSearchRow();
    const nodes = [buildStorageOverviewSection(fileId, recovery, archives.length)];
    const issueRows = [recovery, ...archives].filter(Boolean);
    if (issueRows.length) {
        const section = element('div', undefined, 'slcp-storage-section');
        section.append(element('div', uiText('Recovery & unsaved drafts'), 'slcp-storage-section-title'), ...issueRows);
        nodes.push(section);
    } else {
        const healthy = element('div', undefined, 'slcp-storage-ok-banner');
        healthy.append(
            element('span', uiText('All synced'), 'slcp-storage-ok-badge'),
            element('span', uiText('No recovery actions are needed for this chat.'), 'slcp-storage-ok-text')
        );
        nodes.push(healthy);
    }
    if (search) {
        const advanced = element('details', undefined, 'slcp-storage-details');
        const summary = element('summary', uiText('Reconnect or find an existing session file'), 'slcp-storage-details-summary');
        advanced.append(summary, search);
        nodes.push(advanced);
    }
    byId('slcp-storage-body').replaceChildren(...nodes);
}

function resetEditor() {
    editor = null;
    byId('slcp-pm-editor')?.replaceChildren();
}

async function canDiscard() {
    const draft = editor;
    if (!draft) return true;
    if (draft.saving) return false;
    if (draft.changed() && !await showCustomDialog({
        type: 'confirm', title: 'Discard this draft?', message: 'Your changes to this preset prompt have not been saved.',
    })) return false;
    return editor === draft;
}

export async function closePromptManager() {
    if (!await canDiscard()) return;
    resetEditor();
    byId('slcp-pm-modal').style.display = 'none';
    byId('slcp-menu-trigger')?.focus();
}

function beginEdit(profile, row) {
    const area = byId('slcp-pm-editor');
    const form = element('div', undefined, 'slcp-pm-edit-grid');
    const inputs = {};
    const add = (key, label, choices, type = 'text') => {
        const wrap = element('label', undefined, 'slcp-pm-edit-field');
        wrap.append(element('span', label));
        const input = element(choices ? 'select' : key === 'content' ? 'textarea' : 'input');
        input.className = key === 'content' ? 'slcp-sp-textarea' : 'slcp-sp-input';
        if (choices) for (const [value, text] of choices) {
            const option = element('option', text); option.value = value; input.append(option);
        }
        else if (key !== 'content') input.type = type;
        if (type === 'checkbox') input.checked = !!row.settings[key];
        else input.value = key === 'injection_trigger' ? row.settings[key].join(', ') : row.settings[key];
        if (key === 'content') { input.rows = 12; wrap.classList.add('slcp-pm-edit-content'); }
        inputs[key] = input;
        if(type==='checkbox'){
            wrap.classList.add('slcp-x-switch');const label=wrap.firstChild;label.remove();const track=element('span',undefined,'slcp-x-switch-track');track.append(element('span'));wrap.append(input,track,label);
        }else wrap.append(input);
        form.append(wrap);
    };
    add('name', 'Name');
    add('role', 'Role', [['system','System'],['user','User'],['assistant','Assistant']]);
    add('injection_position', 'Position', [['0','Relative'],['1','In-chat @ Depth']]);
    add('injection_depth', 'Depth', null, 'number');
    add('injection_order', 'Order', null, 'number');
    add('injection_trigger', 'Triggers (comma separated; empty = all types)');
    add('enabled', 'Enabled in SillyTavern', null, 'checkbox');
    add('forbid_overrides', 'Forbid overrides', null, 'checkbox');
    add('content', 'Prompt');
    const value = () => Object.fromEntries(Object.entries(inputs).map(([key, input]) => [key,
        input.type === 'checkbox' ? input.checked : ['injection_depth','injection_order','injection_position'].includes(key) ? Number(input.value) :
        key === 'injection_trigger' ? input.value.split(',').map(v => v.trim()).filter(Boolean) : input.value]));
    const target = { profileId: profile.profileId, presetName: profile.presetName, id: row.id };
    const draft = { target, field: inputs.content, changed: () => JSON.stringify(Object.keys(row.settings).map(key => value()[key])) !== JSON.stringify(Object.values(row.settings)),
        activation: getSessionActivationToken(), saving: false };
    editor = draft;
    const note = element('div', '', 'slcp-sp-hint'); note.setAttribute('role', 'status');
    const save = localizedButton('Save to preset', async () => {
        if (editor !== draft || draft.saving) return;
        const next = value();
        if (!draft.changed()) { resetEditor(); refreshPromptManager(); return; }
        draft.saving = true;
        save.disabled = true; Object.values(inputs).forEach(input => { input.disabled = true; });
        let receipt;
        try {
            receipt=await beginManualJournalChange('native-prompt',profile.presetName+' / '+row.name,{...target,before:row.content,after:next.content,beforeSettings:row.settings,afterSettings:next});
            await writeNativePromptSettings(target, row.settings, next,
                () => editor === draft && draft.activation === getSessionActivationToken());
            finishManualJournalChange(receipt,true);
            if (editor === draft) { resetEditor(); refreshPromptManager(); byId('slcp-pm-status').textContent = 'Saved to ' + profile.presetName + '.'; }
        } catch (error) { if(receipt)finishManualJournalChange(receipt,false,error.message);note.textContent = error.message; }
        finally { draft.saving = save.disabled = false; Object.values(inputs).forEach(input => { input.disabled = false; }); }
    });
    const actions = element('div', undefined, 'slcp-pm-toolbar');
    actions.append(localizedButton('Diff', () => openTextDiffModal('Prompt settings: current -> draft', JSON.stringify(row.settings, null, 2), JSON.stringify(value(), null, 2))),
        save, localizedButton('Cancel', async () => { if (await canDiscard()) { resetEditor(); refreshPromptManager(); } }));
    area.replaceChildren(element('strong', 'Edit ' + row.name), form, actions, note);
    enhancePromptEditor(area, inputs.content, profile, row);
    refreshPromptManager(); inputs.name.focus(); area.scrollIntoView?.({ block: 'nearest' });
}

async function savePromptOrder(profile,identifiers){
    const beforeOrder=readNativePromptOrder();if(!beforeOrder)throw new Error(uiText('The native prompt order is unavailable.'));
    const visibleIds = new Set(profile.rows.filter(row => row.attached).map(row => row.id));
    const visibleOrder = beforeOrder.filter(id => visibleIds.has(id));
    if (identifiers.length === visibleOrder.length && new Set(identifiers).size === visibleOrder.length && identifiers.every(id => visibleIds.has(id))) {
        let index = 0;
        identifiers = beforeOrder.map(id => visibleIds.has(id) ? identifiers[index++] : id);
    }
    const receipt=await beginManualJournalChange('native-prompt',profile.presetName+' / Prompt order',{profileId:profile.profileId,presetName:profile.presetName,id:'__prompt_order__',kind:'order',before:JSON.stringify(beforeOrder),after:JSON.stringify(identifiers),beforeOrder,afterOrder:identifiers});
    try{await writeNativePromptOrder(profile,identifiers,receipt.current);finishManualJournalChange(receipt,true);}catch(error){finishManualJournalChange(receipt,false,error.message);throw error;}
}

export function openPromptManager(promptId = null) {
    const modal = byId('slcp-pm-modal');
    if (!modal) return;
    if (modal.style.display === 'none') {
        selectedId = null;
        byId('slcp-pm-search').value = '';
        byId('slcp-pm-filter').value = 'all';
    }
    modal.style.display = 'flex';
    bringWindowToFront(modal);
    if(promptId)selectedId=promptId;
    refreshPromptManager();
    byId('slcp-pm-search')?.focus();
}

export function refreshPromptManager() {
    refreshSessionStorage();
    const modal = byId('slcp-pm-modal');
    if (!modal || modal.style.display === 'none') return;
    const profile = readNativePromptProfile();
    const rows = profile.rows;
    const effective = getEffectiveSettings();
    const contextEnabled = !!effective.includeSystemPrompt;
    if (editor && (editor.target.profileId !== profile.profileId || editor.target.presetName !== profile.presetName ||
        editor.activation !== getSessionActivationToken() || !rows.some(row => row.id === editor.target.id && row.editable))) resetEditor();
    const title = byId('slcp-pm-profile');
    if (title) title.textContent = profile.presetName || auditLabel('Active SillyTavern preset');
    byId('slcp-pm-scope-note').textContent = profile.presetName ? 'SillyTavern preset · ' + profile.presetName : '';
    const status = byId('slcp-pm-status'), list = byId('slcp-pm-list');
    list.replaceChildren();
    if (!rows.length) {
        list.append(element('p', auditLabel(profile.reason || '') || 'This preset has no prompts.', 'slcp-journal-empty'));
        status.textContent = '';
        return;
    }
    const search = byId('slcp-pm-search')?.value.trim().toLowerCase() || '';
    const filter = byId('slcp-pm-filter')?.value || 'all';
    const visible = rows.filter(row => (filter !== 'included' || row.enabled) && (filter !== 'excluded' || !row.enabled) &&
        (filter !== 'editable' || row.editable) && [row.name, row.id, row.content].some(value => value?.toLowerCase().includes(search)));
    const entry = visible.find(row => row.id === selectedId) || visible[0];
    status.textContent = auditLabel(profile.reason || '') || `${visible.length} of ${rows.length} prompts \u00b7 Copilot context ${contextEnabled ? 'enabled' : 'disabled in Settings'}. Preset edits affect every chat using it.`;
    if (!entry) { list.append(element('p', uiText('No prompts match your filters.'), 'slcp-journal-empty')); return; }
    const library = element('div', undefined, 'slcp-pm-library');
    const nav = element('div', undefined, 'slcp-pm-nav');
    nav.setAttribute('role', 'group'); nav.setAttribute('aria-label', 'Preset prompts');
    for (const item of visible) {
        const choice = button(item.name || item.id, async () => {
            if (!await canDiscard()) return;
            resetEditor();
            selectedId = item.id; refreshPromptManager();
            list.querySelector('.slcp-pm-nav [aria-pressed="true"]')?.focus();
        });
        choice.setAttribute('aria-pressed', String(item === entry));
        const navRow = element('div', undefined, 'slcp-pm-nav-row');
        navRow.dataset.promptId = item.id;
        navRow.dataset.enabled = String(item.enabled);
        const key = JSON.stringify(['openai', profile.presetName, item.id]);
        const switchControl = toggle(uiText('Copilot context'), false, () => {});
        const include = switchControl.querySelector('input');
        include.checked = typeof effective.stPromptControls?.[key]?.included === 'boolean' ? effective.stPromptControls[key].included : item.enabled;
        include.disabled = !contextEnabled;
        include.title = contextEnabled ? 'Send this prompt to Copilot' : 'Enable preset prompt context in Copilot Settings';
        include.setAttribute('aria-label', 'Include ' + item.name + ' in Copilot context');
        include.addEventListener('change', () => {
            const controls = structuredClone(getEffectiveSettings().stPromptControls || {});
            controls[key] = { ...controls[key], included: include.checked };
            if (isActiveSessionReady()) setSessionOverride('stPromptControls', controls);
            else { getSettings().stPromptControls = controls; saveSettings(); }
            refreshPromptManager();
        });
        const meta = element('small', `${item.enabled ? 'ST on' : 'ST off'} · ${item.role} · ~${Math.ceil(item.content.length / 3.5)} tkns`, 'slcp-pm-nav-meta');
        choice.append(meta);
        navRow.append(switchControl, choice);
        const handle = button('', () => {});handle.append(icon('grip'));handle.className='slcp-pm-drag';handle.title=uiText('Drag to reorder SillyTavern prompts. Arrow keys move this prompt.');handle.setAttribute('aria-label','Move '+item.name);
        handle.disabled=!!search||filter!=='all'||!item.attached||!!editor;
        handle.addEventListener('keydown',async event=>{
            if(!['ArrowUp','ArrowDown'].includes(event.key)||handle.disabled)return;event.preventDefault();
            const ids=rows.filter(r=>r.attached).map(r=>r.id),index=ids.indexOf(item.id),next=index+(event.key==='ArrowUp'?-1:1);if(next<0||next>=ids.length)return;
            [ids[index],ids[next]]=[ids[next],ids[index]];try{await savePromptOrder(profile,ids);refreshPromptManager();}catch(error){status.textContent=error.message;}
        });
        if(item.attached)navRow.append(handle);nav.append(navRow);
    }
    const detail = element('article', undefined, 'slcp-pm-row');
    detail.dataset.enabled = String(entry.enabled);
    detail.dataset.role = entry.role;
    detail.append(element('strong', entry.name || entry.id), element('div',
        [entry.marker ? 'Dynamic marker' : entry.role, entry.enabled ? 'Enabled in ST' : 'Disabled in ST', entry.settings?.injection_position === 1 ? 'In-chat @ ' + entry.settings.injection_depth : 'Relative', 'Order ' + (entry.settings?.injection_order ?? 100), 'Triggers: ' + (entry.settings?.injection_trigger?.join(', ') || 'all types'), entry.settings?.forbid_overrides ? 'Overrides forbidden' : '', entry.id].filter(Boolean).join(' · '), 'slcp-sp-hint'));
    if (entry.reason && !entry.marker) detail.append(element('div', entry.reason, 'slcp-sp-hint'));
    detail.append(element('pre', entry.content || (entry.marker ? 'SillyTavern fills this marker when it builds the prompt.' : '(Empty prompt)'), 'slcp-pm-text'));
    if ((entry.editable||entry.marker) && entry.settings && !editor) {
        const nativeSwitch=toggle(uiText('Enabled in SillyTavern · changes this preset for all chats'),entry.enabled,async enabled=>{
            const target={profileId:profile.profileId,presetName:profile.presetName,id:entry.id},next={...entry.settings,enabled};
            const receipt=await beginManualJournalChange('native-prompt',profile.presetName+' / '+entry.name,{...target,before:entry.content,after:entry.content,beforeSettings:entry.settings,afterSettings:next});
            try{await writeNativePromptSettings(target,entry.settings,next,receipt.current);finishManualJournalChange(receipt,true);refreshPromptManager();}catch(error){finishManualJournalChange(receipt,false,error.message);throw error;}
        });detail.append(nativeSwitch);
    }
    if (entry.editable && !editor) {
        const actions = element('div', undefined, 'slcp-pm-toolbar');
        actions.append(localizedButton('Edit prompt', () => beginEdit(profile, entry)));
        detail.append(actions);
    }
    library.append(nav, detail);
    if(!search&&filter==='all'&&!editor)attachPromptDrag(nav,async ids=>{await savePromptOrder(profile,ids.filter(id=>rows.find(row=>row.id===id)?.attached));refreshPromptManager();});
    list.append(library);
}

export function setupPromptManagerListeners() {
    for (const id of ['slcp-pm-modal', 'slcp-storage-modal', 'slcp-journal-modal']) {
        const modal = byId(id);
        modal?.addEventListener('keydown', event => {
            if (event.key !== 'Tab') return;
            const controls = [...modal.querySelectorAll('button, input, select, textarea, summary, [tabindex="0"]')]
                .filter(el => !el.disabled && el.getClientRects().length);
            const end = event.shiftKey ? controls[0] : controls.at(-1);
            if (end && document.activeElement === end) {
                event.preventDefault();
                (event.shiftKey ? controls.at(-1) : controls[0]).focus();
            }
        });
    }
    byId('slcp-pm-refresh')?.addEventListener('click', refreshPromptManager);
    byId('slcp-pm-search')?.addEventListener('input', refreshPromptManager);
    byId('slcp-pm-filter')?.addEventListener('change', refreshPromptManager);
    const ctx = SillyTavern.getContext(), events = ctx.event_types || {};
    for (const name of ['CONNECTION_PROFILE_LOADED', 'CONNECTION_PROFILE_UPDATED', 'CONNECTION_PROFILE_DELETED', 'OAI_PRESET_CHANGED_AFTER', 'PRESET_CHANGED']) {
        ctx.eventSource?.on(events[name] || name.toLowerCase(), refreshPromptManager);
    }
    byId('slcp-open-pm')?.addEventListener('click', openPromptManager);
    byId('slcp-sp-open-pm')?.addEventListener('click', () => { closeSettingsPanel(); openPromptManager(); });
    byId('slcp-pm-close')?.addEventListener('click', closePromptManager);
    const closeStorage = () => {
        byId('slcp-storage-modal').style.display = 'none';
        byId('slcp-storage-body').replaceChildren();
        bringWindowToFront();
        byId('slcp-sess-trigger')?.focus();
    };
    byId('slcp-session-storage-btn')?.addEventListener('click', openSessionStorageModal);
    byId('slcp-storage-close')?.addEventListener('click', closeStorage);
    for (const [id, close] of [['slcp-pm-modal', closePromptManager], ['slcp-storage-modal', closeStorage]]) {
        const modal = byId(id);
        modal?.addEventListener('keydown', e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } });
        modal?.addEventListener('click', e => { if (e.target === modal) close(); });
    }
}
