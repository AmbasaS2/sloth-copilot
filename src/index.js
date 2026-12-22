import { prepareSettings } from './utils/namespace.js';
import { copilotNotice, copilotNoticeFormat } from "./utils/sloth-i18n.js";
import { isComposingKey } from './utils/sloth-runtime.js';
import { icon } from './ui/ui-icons.js';
import { setupSlothDataControls } from './utils/sloth-data-ui.js';
import { setupSlothLayout } from './ui/sloth-layout.js';
import { setupPersonaSettings } from './utils/sloth-persona.js';
import { configureLocale, localizeTemplate, setupSlothSettings, t } from './utils/sloth-i18n.js';
import { setupOnboarding } from './features/feature-onboarding.js';
import { EXT_NAME, EXT_DISPLAY, CHANGELOG, I, WIN_ID, ICON_ID, MODAL_ID, ICON_STORAGE_KEY } from './constants.js';
import { state } from './state.js';
import { setupExpansion } from './features/feature-expansion.js';
import { setCopilotMenuOpen } from './ui/ui-expansion.js';
import { sortSessions, sessionTagBadges, openSessionOrganizer } from './features/feature-session-organizer.js';
import { getSettings, saveSettings, ensureCopilotData, isActiveSessionReady, isBucketForCurrentChat, getChatStorageIdentity, getChatBucket, setActiveSession, confirmDeleteCurrentSession, getCurrentSession, exportCurrentSession, importSession, showSessionDialog } from './session.js';
import { _dbgSetupGlobalErrorHandlers, _dbgAdd, dbgDownload, _dbgSnapshotSettings } from './utils/util-debug.js';
import { showCustomDialog, escHtml, autoResize, copyText } from './utils/util-dom.js';
import { setupExternalWIChangeListener } from './features/feature-lorebook-engine.js';

import { restoreWindowState, getWindowMode, applyCustomTheme, applyWindowBackground, hideWindow, showWindow, minimize, toggleVisibility, makeDraggable, makeResizable, makeIconDraggable, updateIconVisibility, toggleGhostMode, setupGhostHotkey, setupHotkey, bringWindowToFront } from './ui/ui-window.js';
import { setupSettingsPanelListeners, setupSettingsHandlers, buildThemeEditor, updateSettingsUI, updateProfilesList, updateSPConnProfileList, _takeProfileSnapshot, openSettingsPanel, syncOverlayUI } from './ui/ui-settings.js';
import { setupLorebookManagerListeners, openLorebookManager } from './features/feature-lorebook-ui.js';
import { setupCharacterManagerListeners, openCharacterManager } from './features/feature-character-manager-ui.js';
import { updateMemoryDot } from './features/feature-memory.js';
import { setupChatPickerListeners, onChatChanged, updateDepthSlidersMax, renderSession, regenerateLastResponse, openSearch, navigateSearch, performSearch, closeSearch, openChatPicker, toggleSearchWholeWord, setupDepthClickEdit, updateMsgCount, setupSearchHotkey, setupMessagesScrollTracking, openChangeJournal } from './ui/ui-chat.js';
import { checkChangelogAutoShow, setupChangelogListeners, openChangelog, openFavoritesPanel, closeFavoritesPanel, openInspector, closeInspector, ensureInspectorJsonRendered, rememberInspectorPosition, restoreInspectorPosition, renderQuickPromptsBar } from './ui/ui-widgets.js';
import { _setupAttachButton, _renderAttachmentPreviews } from './features/feature-attachments.js';

import * as apiMod from './api.js';

export let ST_Host = null;
export let ST_WorldInfo = null;
export let ST_Utils = null;
export let extVersion = '?';
export let __extPath = 'third-party/sloth-copilot';

const modulePath = new URL(import.meta.url).pathname.match(/\/scripts\/extensions\/(.+)\/[^\/]+\.js$/);
if (modulePath) __extPath = decodeURI(modulePath[1]).replace(/\/src$/, '');

async function loadManifestVersion() {
    try {
        const res = await fetch(`/scripts/extensions/${__extPath}/manifest.json`);
        if (res.ok) {
            const manifest = await res.json();
            extVersion = manifest.version || CHANGELOG[0]?.version || '?';
        } else {
            extVersion = CHANGELOG[0]?.version || '?';
        }
    } catch (_) {
        extVersion = CHANGELOG[0]?.version || '?';
    }
}

async function injectUI() {
    const ctx = SillyTavern.getContext();
    const parseTemplate = (html) => {
        if (!html) return '';
        return html.replace(/\$\{I\.([a-zA-Z0-9_]+)\}/g, (_, iconName) => I[iconName] || '');
    };
    const loadAndInject = async (templateName) => {
        const html = await ctx.renderExtensionTemplateAsync(__extPath, templateName);
        if (html) {
            const wrapper = document.createElement('div');
            wrapper.innerHTML = parseTemplate(html);
            localizeTemplate(wrapper);
            while (wrapper.firstChild) document.body.appendChild(wrapper.firstChild);
        } else {
            console.error(`[${EXT_DISPLAY}] Couldn't load HTML: ${templateName}.html`);
        }
    };
    const templates = ['window', 'lorebook_manager', 'character_manager', 'settings_overlay', 'chat_picker'];
    await Promise.all(templates.map(loadAndInject));

    const iconEl = document.getElementById(ICON_ID);
    if (iconEl && iconEl.parentElement !== document.body) {
        document.body.appendChild(iconEl);
    }
}

export function refreshSessionDropdown() {
    const bucket = getChatBucket();
    const nameEl = document.getElementById('slcp-sess-name');
    const listEl = document.getElementById('slcp-sess-list');
    if (!nameEl || !listEl) return;
    const activeSess = bucket.sessions.find(s => s.id === bucket.activeSessionId);
    nameEl.textContent = !isActiveSessionReady() ? t('Conversation unavailable') : activeSess?.name || t('No Sessions');
    listEl.innerHTML = '';

    if (!bucket.sessions.length) {
        listEl.innerHTML = !isActiveSessionReady()
            ? `<div class="slcp-sess-empty-label">${t('Session storage needs attention — open Session files')}</div>`
            : `<div class="slcp-sess-empty-label">${t('No sessions — create one below')}</div>`;
    } else {
        for (const sess of sortSessions(bucket.sessions)) {
            const item = document.createElement('div');
            item.className = `slcp-sess-item${sess.id === bucket.activeSessionId ? ' active' : ''}`;
            item.dataset.id = sess.id;

            const dot = document.createElement('span'); dot.className = 'slcp-sess-item-dot';
            const nameSpan = document.createElement('span'); nameSpan.className = 'slcp-sess-item-name'; nameSpan.textContent = sess.name;
            const count = document.createElement('span'); count.className = 'slcp-sess-item-count'; count.textContent = sess.messages.length;

            item.appendChild(dot); item.appendChild(nameSpan); item.appendChild(count);
            if (sess.pinned) nameSpan.prepend(icon('pin'));
            item.appendChild(sessionTagBadges(sess));
            if (sess.isTemporary) {
                const badge = document.createElement('span'); badge.className = 'slcp-sess-tmp-badge';
                badge.title = 'Temporary session — will be deleted on switch'; badge.textContent = 'tmp';
                item.appendChild(badge);
            }

            if (sess.id === bucket.activeSessionId) {
                const tmpBtn = document.createElement('button');
                tmpBtn.className = `slcp-sess-tmp-btn${sess.isTemporary ? ' active' : ''}`;
                tmpBtn.title = sess.isTemporary ? 'Make permanent' : 'Make temporary';
                tmpBtn.append(icon('history'));
                tmpBtn.addEventListener('click', e => {
                    e.stopPropagation();
                    sess.isTemporary = !sess.isTemporary;
                    import('./session.js').then(m => m.saveSessionsToMetadata());
                    refreshSessionDropdown();
                });
                item.appendChild(tmpBtn);
            }

            item.addEventListener('click', async () => {
                const actSess = bucket.sessions.find(s => s.id === bucket.activeSessionId);
                if (actSess && actSess.isTemporary && actSess.id !== sess.id) {
                    const ok = await showCustomDialog({
                        type: 'confirm',
                        title: 'Delete Temporary Session?',
                        message: 'Your current session is temporary. Switching will permanently delete it. Continue?'
                    });
                    if (!ok) return;
                }

                setActiveSession(sess.id);
                refreshSessionDropdown();
                renderSession(getCurrentSession());
                document.getElementById('slcp-sess-panel')?.classList.remove('open');
                document.getElementById('slcp-sess-trigger')?.classList.remove('open');
            });
            listEl.appendChild(item);
        }
    }
}

function addWandButton() {
    const menu = document.getElementById('extensionsMenu');
    if (!menu || document.getElementById('slcp-wand-btn')) return;
    const btn = document.createElement('div');
    btn.id = 'slcp-wand-btn';
    btn.classList.add('list-group-item', 'flex-container', 'flexGap5');
    btn.innerHTML = `<div class="fa-solid fa-robot extensionsMenuExtensionButton"></div><span>${t(EXT_DISPLAY)}</span>`;
    btn.style.display = getSettings().enabled ? '' : 'none';
    btn.addEventListener('click', () => toggleVisibility());
    menu.appendChild(btn);
}

function attachWindowListeners() {
    const windowEl = document.getElementById(WIN_ID);
    const iconEl = document.getElementById(ICON_ID);
    const modalEl = document.getElementById(MODAL_ID);

    if (windowEl) {
        makeDraggable(document.getElementById('slcp-drag-handle'), windowEl);
        makeResizable(windowEl);
    }

    document.addEventListener('pointerdown', e => {
        const win = document.getElementById(WIN_ID);
        if (!win || win.style.display === 'none') {
            state.copilotActive = false;
            return;
        }
        const clickedInside = win.contains(e.target) ||
                              e.target.closest('.slcp-dialog-overlay, .slcp-modal-overlay') ||
                              document.getElementById('slcp-settings-overlay')?.contains(e.target) ||
                              document.getElementById('slcp-lb-overlay')?.contains(e.target) ||
                              document.getElementById('slcp-char-overlay')?.contains(e.target) ||
                              document.getElementById('slcp-picker-overlay')?.contains(e.target) ||
                              document.getElementById('slcp-diff-modal')?.contains(e.target);
        state.copilotActive = !!clickedInside;
    }, true);

    window.addEventListener('resize', () => {
        if (windowEl && windowEl.style.display !== 'none') {
            try {
                const saved = localStorage.getItem('slcp-win-pos');
                if (saved) {
                    const { x, y } = JSON.parse(saved);
                    if (x != null) {
                        const r = windowEl.getBoundingClientRect();
                        const maxLeft = Math.max(0, window.innerWidth - r.width);
                        const maxTop = Math.max(0, window.innerHeight - r.height);
                        windowEl.style.left = `${Math.max(0, Math.min(x, maxLeft))}px`;
                        windowEl.style.top = `${Math.max(0, Math.min(y, maxTop))}px`;
                    }
                }
            } catch(e) {}
        }
        if (iconEl && iconEl.style.display !== 'none') {
            const vw = window.innerWidth;
            const vh = window.innerHeight;
            const iconSize = iconEl.offsetWidth || 30;
            const savedIconPos = localStorage.getItem(ICON_STORAGE_KEY);
            if (savedIconPos) {
                try {
                    const pos = JSON.parse(savedIconPos);
                    const left = parseFloat(pos.left);
                    const top = parseFloat(pos.top);
                    if (!isNaN(left) && !isNaN(top)) {
                        let newLeft = Math.max(0, Math.min(left, vw - iconSize));
                        let newTop = Math.max(0, Math.min(top, vh - iconSize));
                        iconEl.style.left = `${newLeft}px`;
                        iconEl.style.top = `${newTop}px`;
                    }
                } catch(e) {}
            }
        }
    });

    document.getElementById('slcp-min-btn')?.addEventListener('click', () => minimize());
    document.getElementById('slcp-close-btn')?.addEventListener('click', () => hideWindow());
    document.getElementById('slcp-ext-settings-btn')?.addEventListener('click', () => openSettingsPanel());
    if (iconEl) makeIconDraggable(iconEl);

    document.getElementById('slcp-ghost-btn')?.addEventListener('click', () => toggleGhostMode());

    // Session dropdown
    document.getElementById('slcp-sess-trigger')?.addEventListener('click', e => {
        e.stopPropagation();
        if (state.generating) { copilotNotice.warning('Please wait for generation to finish.', EXT_DISPLAY); return; }
        const panel = document.getElementById('slcp-sess-panel'); const trigger = document.getElementById('slcp-sess-trigger');
        const isOpen = panel.classList.contains('open');
        panel.classList.toggle('open', !isOpen); trigger.classList.toggle('open', !isOpen);
        if (!isOpen) refreshSessionDropdown();
    });
    document.addEventListener('click', e => {
        const dd = document.getElementById('slcp-sess-dropdown');
        if (dd && !dd.contains(e.target)) {
            document.getElementById('slcp-sess-panel')?.classList.remove('open');
            document.getElementById('slcp-sess-trigger')?.classList.remove('open');
        }
        const menuDd = document.getElementById('slcp-menu-dropdown');
        if (menuDd && !menuDd.contains(e.target)) {
            setCopilotMenuOpen(false);
        }
        if (!e.target.closest('.slcp-lb-proposal-world-dd')) {
            document.querySelectorAll('.slcp-lb-proposal-world-panel.open').forEach(p => {
                p.classList.remove('open'); p.previousElementSibling?.classList.remove('open');
            });
        }
    });

    document.getElementById('slcp-new-sess-btn')?.addEventListener('click', async () => {
        if (!isActiveSessionReady()) {
            const ctx = SillyTavern.getContext();
            const activeChatId = (typeof ctx.getCurrentChatId === 'function' ? ctx.getCurrentChatId() : null) || ctx.chatId;
            if (activeChatId && activeChatId !== 'default') {
                copilotNotice.warning(t('Resolve the existing conversation link before creating a new one.'), EXT_DISPLAY);
                import('./ui/ui-prompt-manager.js').then(m => m.openSessionStorageModal?.());
                return;
            }
        }
        const bucket = getChatBucket();
        const activeSess = bucket.sessions.find(s => s.id === bucket.activeSessionId);
        if (activeSess && activeSess.isTemporary) {
            const ok = await showCustomDialog({
                type: 'confirm',
                title: 'Delete Temporary Session?',
                message: 'Your current session is temporary. Creating a new one will permanently delete it. Continue?'
            });
            if (!ok) return;
        }

        const defaultName = copilotNoticeFormat('Conversation {0}', bucket.sessions.length + 1);
        const result = await showSessionDialog({ defaultName });
        if (result === null) return;

        import('./session.js').then(m => {
            m.createSession(result.name.trim() || defaultName, result.isTemporary);
            refreshSessionDropdown();
            renderSession(getCurrentSession());
            document.getElementById('slcp-sess-panel')?.classList.remove('open');
            document.getElementById('slcp-sess-trigger')?.classList.remove('open');
        });
    });

    document.getElementById('slcp-rename-sess-btn')?.addEventListener('click', async () => {
        const sess = getCurrentSession();
        if (!sess) return;
        const oldName = sess.name;
        const newName = await showCustomDialog({ type: 'prompt', title: 'Rename Session', message: 'New session name:', defaultValue: sess.name });
        if (!newName?.trim() || newName.trim() === oldName) return;
        sess.name = newName.trim();
        import('./session.js').then(m => m.saveSessionsToMetadata());
        refreshSessionDropdown();
        _dbgAdd('SESSION_RENAMED', { id: sess.id, oldName, newName: sess.name });
    });

    document.getElementById('slcp-del-sess-btn')?.addEventListener('click', async () => {
        const result = await confirmDeleteCurrentSession(() => showCustomDialog({ type: 'confirm', title: 'Delete Session', message: 'Delete this session and all its messages? This cannot be undone.' }));
        if (result.status !== 'deleted') return;
        refreshSessionDropdown(); renderSession(result.session);
    });

    document.getElementById('slcp-export-sess-btn')?.addEventListener('click', () => {
        document.getElementById('slcp-sess-panel')?.classList.remove('open');
        document.getElementById('slcp-sess-trigger')?.classList.remove('open');
        exportCurrentSession();
    });

    document.getElementById('slcp-import-sess-btn')?.addEventListener('click', () => {
        document.getElementById('slcp-sess-panel')?.classList.remove('open');
        document.getElementById('slcp-sess-trigger')?.classList.remove('open');
        importSession(() => {
            refreshSessionDropdown();
            renderSession(getCurrentSession());
        });
    });

    _setupAttachButton();

    // Toolbar actions
    document.getElementById('slcp-regen-btn')?.addEventListener('click', () => {
        const sess = getCurrentSession();
        regenerateLastResponse(sess);
    });

    document.getElementById('slcp-menu-trigger')?.addEventListener('click', e => {
        e.stopPropagation();
        const panel = document.getElementById('slcp-menu-panel');
        const trigger = document.getElementById('slcp-menu-trigger');
        const isOpen = panel.classList.contains('open');
        setCopilotMenuOpen(!isOpen);
    });
    document.getElementById('slcp-menu-lb-item')?.addEventListener('click', () => {
        setCopilotMenuOpen(false);
        openLorebookManager();
    });
    document.getElementById('slcp-menu-char-item')?.addEventListener('click', () => {
        setCopilotMenuOpen(false);
        openCharacterManager();
    });
    document.getElementById('slcp-menu-prompt-item')?.addEventListener('click', () => {
        setCopilotMenuOpen(false);
        import('./ui/ui-prompt-manager.js').then(m => m.openPromptManager());
    });
    document.getElementById('slcp-menu-journal-item')?.addEventListener('click', () => {
        setCopilotMenuOpen(false);
        import('./features/feature-journal-history.js').then(m=>m.openJournalHistory());
    });

    document.getElementById('slcp-search-btn')?.addEventListener('click', () => { state.searchOpen ? closeSearch() : openSearch(); });
    document.getElementById('slcp-pick-btn')?.addEventListener('click', () => openChatPicker());

    document.getElementById('slcp-fav-btn')?.addEventListener('click', () => {
        const panel = document.getElementById('slcp-fav-panel');
        if (panel?.style.display === 'none' || !panel?.style.display) openFavoritesPanel();
        else closeFavoritesPanel();
    });
    document.getElementById('slcp-fav-close')?.addEventListener('click', () => closeFavoritesPanel());

    document.getElementById('slcp-qp-toggle-btn')?.addEventListener('click', () => {
        const s = getSettings();
        if (!s.quickPrompts?.length) { openSettingsPanel('prompts'); return; }
        s.quickPromptsVisible = !s.quickPromptsVisible; saveSettings();
        import('./ui/ui-widgets.js').then(m => m.renderQuickPromptsBar());
    });

    document.getElementById('slcp-inspect-btn')?.addEventListener('click', () => openInspector());

    const qpBar = document.getElementById('slcp-qp-bar');
    if (qpBar) {
        qpBar.addEventListener('wheel', e => {
            if (Math.abs(e.deltaY) < Math.abs(e.deltaX)) return;
            e.preventDefault();
            const delta = e.deltaMode === 1 ? e.deltaY * 20 : e.deltaMode === 2 ? e.deltaY * 200 : e.deltaY;
            qpBar.scrollLeft += delta;
        }, { passive: false });
    }

    document.getElementById('slcp-search-close')?.addEventListener('click', () => closeSearch());
    document.getElementById('slcp-search-prev')?.addEventListener('click', () => navigateSearch(-1));
    document.getElementById('slcp-search-next')?.addEventListener('click', () => navigateSearch(1));
    document.getElementById('slcp-search-word')?.addEventListener('click', () => toggleSearchWholeWord());

    const searchInputEl = document.getElementById('slcp-search-input');
    if (searchInputEl) {
        searchInputEl.addEventListener('input', () => {
            state.searchQuery = searchInputEl.value;
            clearTimeout(state.searchDebounceId);
            state.searchDebounceId = setTimeout(performSearch, 220);
        });
        searchInputEl.addEventListener('keydown', e => {
            if (e.key !== 'Enter' && e.key !== 'Escape') return;
            e.stopPropagation();
            if (isComposingKey(e)) return;
            e.preventDefault();
            if (e.key === 'Enter') navigateSearch(e.shiftKey ? -1 : 1);
            else closeSearch();
        });
    }

    document.getElementById('slcp-stop-btn')?.addEventListener('click', () => {
        state.abortController?.abort();
        const { stopGeneration } = SillyTavern.getContext();
        if (typeof stopGeneration === 'function') stopGeneration();
    });

    const inputEl = document.getElementById('slcp-input');
    if (inputEl) {
        inputEl.addEventListener('input', () => {
            autoResize(inputEl);
            updateMsgCount(getCurrentSession());
        });
        inputEl.addEventListener('keydown', e => {
            if (e.key !== 'Enter') return;
            e.stopPropagation();
            if (isComposingKey(e) || e.shiftKey || e.ctrlKey || e.altKey || e.metaKey) return;
            const isMobile = window.innerWidth <= 900 || ('ontouchstart' in window);
            if (!isMobile) {
                e.preventDefault();
                if (!e.repeat) document.getElementById('slcp-send-btn')?.click();
            }
        });
    }
    const sendDraft = apiMod.createDraftSendHandler({
        onSessionCreated: () => { refreshSessionDropdown(); renderSession(getCurrentSession()); },
        readInput: () => inputEl?.value || '',
        onDraftConsumed: input => {
            if (inputEl?.value === input) { inputEl.value = ''; autoResize(inputEl); }
            _renderAttachmentPreviews();
        },
    });
    document.getElementById('slcp-send-btn')?.addEventListener('click', async () => {
        const requested = JSON.stringify(JSON.parse(getChatStorageIdentity()).slice(0, 3));
        const stillCurrent = () => requested === JSON.stringify(JSON.parse(getChatStorageIdentity()).slice(0, 3));
        try {
            await ensureCopilotChat();
            if (stillCurrent()) await sendDraft();
        } catch (error) {
            console.error(error);
            if (stillCurrent()) copilotNotice.error(t('Could not send the message. Check the connection and conversation status.'), EXT_DISPLAY);
        }
    });

    // Modals
    document.getElementById('slcp-modal-close')?.addEventListener('click', closeInspector);
    let _modalMouseDown = null;
    modalEl?.addEventListener('mousedown', e => { _modalMouseDown = e.target; });
    modalEl?.addEventListener('click', e => { if (e.target === modalEl && _modalMouseDown === modalEl) closeInspector(); });

    // Diff Modal
    const diffModal = document.getElementById('slcp-diff-modal');
    document.getElementById('slcp-diff-close')?.addEventListener('click', () => { if (diffModal) diffModal.style.display = 'none'; });
    let _diffMouseDown = null;
    diffModal?.addEventListener('mousedown', e => { _diffMouseDown = e.target; });
    diffModal?.addEventListener('click', e => { if (e.target === diffModal && _diffMouseDown === diffModal) diffModal.style.display = 'none'; });

    document.querySelectorAll('.slcp-modal-tab').forEach(tab => {
        tab.addEventListener('click', () => {
            rememberInspectorPosition();
            document.querySelectorAll('.slcp-modal-tab').forEach(t => t.classList.remove('active'));
            tab.classList.add('active');

            const isFormatted = tab.dataset.tab === 'formatted';
            const isJson = tab.dataset.tab === 'json';

            const fmtEl = document.getElementById('slcp-ctx-formatted');
            const jsonEl = document.getElementById('slcp-ctx-json');

            if (fmtEl) fmtEl.style.display = isFormatted ? '' : 'none';
            if (jsonEl) {
                if (isJson) ensureInspectorJsonRendered();
                jsonEl.style.display = isJson ? '' : 'none';
            }

            restoreInspectorPosition();
        });
    });

    document.getElementById('slcp-ctx-copy-btn')?.addEventListener('click', () => {
        const activeTab = document.querySelector('.slcp-modal-tab.active');
        if (activeTab?.dataset.tab === 'json') {
            ensureInspectorJsonRendered();
            copyText(document.getElementById('slcp-ctx-json')?.textContent || '');
        } else {
            import('./ui/ui-widgets.js').then(m => copyText(apiMod.formatPayloadAsText(m._lastInspectorMessages || [])));
        }
    });

    const depthSlider = document.getElementById('slcp-depth-slider');
    if (depthSlider) {
        depthSlider.value = getSettings().contextDepth;
        const dv = document.getElementById('slcp-depth-val');
        if(dv) dv.textContent = depthSlider.value;

        depthSlider.addEventListener('input', () => {
            const dv = document.getElementById('slcp-depth-val');
            if(dv) dv.textContent = depthSlider.value;
        });

        depthSlider.addEventListener('change', () => {
            const val = parseInt(depthSlider.value);
            getSettings().contextDepth = val;
            saveSettings();
            syncOverlayUI('contextDepth', val);
            updateMsgCount(getCurrentSession());
        });
    }
    setupDepthClickEdit();
}

let bootStarted = false;
let pendingChatLoad = null;
let pendingChatIdentity = null;
let renderedChatIdentity = null;
let refreshPromptManagerOnDemand = () => {};

function windowIsVisible() {
    return document.getElementById(WIN_ID)?.style.display === 'flex';
}
function sessionUIIsVisible() {
    return windowIsVisible() || !!document.querySelector('.slcp-x-overlay:not([hidden])') || ['slcp-settings-overlay','slcp-pm-modal','slcp-storage-modal','slcp-lb-overlay','slcp-char-overlay','slcp-journal-modal','slcp-command-palette'].some(id => {
        const el = document.getElementById(id);
        return !!el && el.style.display === 'flex' && !el.hidden;
    });
}

// The host may emit two events for one chat selection. Do work only on demand.
export async function ensureCopilotChat({ refresh = false } = {}) {
    const identity = getChatStorageIdentity();
    await ensureCopilotData();
    if (getChatStorageIdentity() !== identity) return;
    if (pendingChatLoad && pendingChatIdentity === identity) return pendingChatLoad;
    const ready = isActiveSessionReady();
    if (ready && !refresh && (!windowIsVisible() || renderedChatIdentity === identity)) return;
    const job = (async () => {
        if (!ready) await onChatChanged();
        else if (refresh && windowIsVisible()) updateDepthSlidersMax();
        const current = getChatStorageIdentity();
        if (windowIsVisible()) {
            const session = isActiveSessionReady() ? getCurrentSession() : null;
            if (refresh || renderedChatIdentity !== current || !session) {
                renderSession(session);
                refreshSessionDropdown();
                renderedChatIdentity = isActiveSessionReady() ? current : null;
            }
        }
        refreshPromptManagerOnDemand();
    })();
    pendingChatLoad = job; pendingChatIdentity = identity;
    try { await job; } finally { if (pendingChatLoad === job) { pendingChatLoad = null; pendingChatIdentity = null; } }
}

async function init() {
    if (bootStarted || document.getElementById(WIN_ID)) return;
    bootStarted = true;
    _dbgSetupGlobalErrorHandlers();

    const hostPath = '/script.js';
    ST_Host = await import(hostPath);
    try { ST_WorldInfo = await import('/scripts/world-info.js'); } catch(e) { console.warn('ST-Copilot: Could not import world-info.js'); }
    try { ST_Utils = await import('/scripts/utils.js'); } catch(e) { console.warn('ST-Copilot: Could not import utils.js'); }

    prepareSettings(SillyTavern.getContext());
    await loadManifestVersion();

    configureLocale(getSettings().slothLanguage);
    _dbgSnapshotSettings();
    await injectUI();

    const ctx = SillyTavern.getContext();
    const container = document.getElementById('extensions_settings') || document.getElementById('extensions_settings2');
    if (container) {
        try {
            const html = await ctx.renderExtensionTemplateAsync(__extPath, 'settings');
            if (html) {
                const wrapper = document.createElement('div');
                wrapper.innerHTML = html;
                localizeTemplate(wrapper);
                while (wrapper.firstChild) container.appendChild(wrapper.firstChild);
            }
        } catch (e) {}
    }

    const aboutVersion = document.getElementById('slcp-about-version');
    if (aboutVersion) aboutVersion.dataset.slothVersion = extVersion;
    setupSlothLayout();
    restoreWindowState(document.getElementById(WIN_ID), document.getElementById(ICON_ID));
    attachWindowListeners();
    setupSettingsHandlers();
    updateSettingsUI();
    setupSettingsPanelListeners();
    setupSlothSettings(getSettings, saveSettings, applyCustomTheme, () => buildThemeEditor());
    setupPersonaSettings(getSettings, saveSettings);
    setupSlothDataControls();
    const { refreshPromptManager, setupPromptManagerListeners } = await import('./ui/ui-prompt-manager.js');
    refreshPromptManagerOnDemand = refreshPromptManager;
    setupPromptManagerListeners();
    setupLorebookManagerListeners();
    setupCharacterManagerListeners();
    setupExternalWIChangeListener();
    setupChatPickerListeners();
    setupChangelogListeners();
    setupSearchHotkey();
    setupGhostHotkey();
    setupHotkey();
    setupMessagesScrollTracking();
    setupExpansion();

    const s = getSettings();
    const windowEl = document.getElementById(WIN_ID);

    if (s.enabled && getWindowMode() === 'open' && windowEl) {
        windowEl.style.display = 'flex';
        state.copilotActive = true;
    } else if (windowEl) {
        windowEl.style.display = 'none';
        state.copilotActive = false;
    }

    updateIconVisibility(document.getElementById(ICON_ID));
    bringWindowToFront();

    const loadActiveChat = () => {
        if (!getSettings().enabled || (!sessionUIIsVisible() && !state.generating)) {
            renderedChatIdentity = null;
            return;
        }
        if (isBucketForCurrentChat() && isActiveSessionReady() && renderedChatIdentity === getChatStorageIdentity()) return;
        return ensureCopilotChat().catch(error => console.error('[Copilot (Sloth)] chat refresh failed', error));
    };
    document.addEventListener('slcp-window-opened', () => {
        ensureCopilotChat({ refresh: true }).catch(error => console.error('[Copilot (Sloth)] chat open failed', error));
    });
    const es = ctx.eventSource || window.eventSource;
    const et = ctx.event_types || window.event_types || {};

    if (es) {
        es.on(et.CHAT_CHANGED || 'chat_changed', loadActiveChat);
        es.on(et.CHARACTER_SELECTED || 'character_selected', loadActiveChat);
        es.on(et.APP_READY || 'app_ready', () => {
            updateProfilesList();
            updateSPConnProfileList();
        });

        const cmEvents = [
            et.CONNECTION_PROFILE_CREATED || 'connection_profile_created',
            et.CONNECTION_PROFILE_UPDATED || 'connection_profile_updated',
            et.CONNECTION_PROFILE_DELETED || 'connection_profile_deleted',
            et.CONNECTION_PROFILE_LOADED || 'connection_profile_loaded'
        ];
        cmEvents.forEach(evt => {
            es.on(evt, () => {
                updateProfilesList();
                updateSPConnProfileList();
            });
        });

        const dynEvents =[
            et.MESSAGE_RECEIVED || 'message_received',
            et.MESSAGE_SENT || 'message_sent',
            et.MESSAGE_DELETED || 'message_deleted',
            et.MESSAGE_UPDATED || 'message_updated',
            et.MESSAGE_SWIPED || 'message_swiped'
        ];

        dynEvents.forEach(e => {
            if (e) es.on(e, () => {
                if (!getSettings().enabled || !sessionUIIsVisible()) return;
                if (windowIsVisible()) updateDepthSlidersMax();
                refreshPromptManager();
            });
        });
        new Set([et.PRESET_CHANGED, et.MAIN_API_CHANGED, et.OAI_PRESET_CHANGED].filter(Boolean))
            .forEach(event => es.on(event, () => { if (sessionUIIsVisible()) refreshPromptManager(); }));
    }

    if (windowIsVisible()) await ensureCopilotChat({ refresh: true }).catch(error => console.warn('[Copilot (Sloth)] data not loaded', error));
    addWandButton();
    setupOnboarding();
    if (getSettings().changelogAutoShow) checkChangelogAutoShow();
    _takeProfileSnapshot();
    updateMemoryDot();

    window.addEventListener('message', e => {
        if (!e.data || typeof e.data !== 'object') return;
        if (e.data.type === 'slcp-iframe-h') {
            document.querySelectorAll('.slcp-html-block-iframe').forEach(f => {
                try { if (f.contentWindow === e.source) f.style.height = `${Math.max(40, Math.min(1200, e.data.h + 16))}px`; } catch(_) {}
            });
        } else if (e.data.type === 'slcp-iframe-bg') {
            document.querySelectorAll('.slcp-html-block-iframe').forEach(f => {
                try { if (f.contentWindow === e.source) f.style.background = e.data.hasBg ? 'transparent' : '#ffffff'; } catch(_) {}
            });
        } else if (e.data.type === 'slcp-iframe-err') {
            document.querySelectorAll('.slcp-html-block-iframe').forEach(f => {
                try {
                    if (f.contentWindow === e.source) {
                        const errEl = f.closest('.slcp-html-block')?.querySelector('.slcp-html-block-error');
                        if (errEl) { errEl.textContent = `Error: ${e.data.msg}`; errEl.style.display = ''; }
                    }
                } catch(_) {}
            });
        }
    });

    const preventSpinBug = e => { if (e.target && e.target.tagName === 'INPUT' && e.target.type === 'number') e.stopPropagation(); };
    [
        windowEl,
        document.getElementById('slcp-settings-overlay'),
        document.getElementById('slcp-lb-overlay'),
        document.getElementById('slcp-char-overlay'),
        document.getElementById('slcp-picker-overlay')
    ].filter(Boolean).forEach(el => {
        el.addEventListener('mousedown', preventSpinBug);
        el.addEventListener('pointerdown', preventSpinBug);
    });

    console.log(`[${EXT_DISPLAY}] Initialized.`);
}

if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
} else {
    setTimeout(init, 0);
}
