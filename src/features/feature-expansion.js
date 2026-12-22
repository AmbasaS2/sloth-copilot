import { copilotNotice } from "../utils/sloth-i18n.js";
import { localizedAction } from '../ui/ui-expansion.js';
import { t as uiText } from '../utils/sloth-i18n.js';
import { icon } from '../ui/ui-icons.js';
import { t } from '../utils/sloth-i18n.js';
import { getSettings, saveSettings, getCopilotData, ensureCopilotData, isCopilotDataReady, getCurrentSession, getActiveSession, getChatBucket } from '../session.js';
import {
    openContextPins,
    pinRoleplayMessage,
    addContextPin,
    getContextPins,
    toggleRoleplayPin,
    syncMessageContextPins,
    syncPinButton,
} from './feature-context-pins.js';
import { openMemoryManager, expireTemporaryMemories } from './feature-memory.js';
import { openJournalHistory } from './feature-journal-history.js';
import { openSessionOrganizer } from './feature-session-organizer.js';
import { openCommandPalette, setupCommandPalette } from '../ui/ui-command-palette.js';
import { action, el, toggle, setCopilotMenuOpen } from '../ui/ui-expansion.js';

export function setupExpansion() {
    const refreshContextCount = () => {
        if (document.getElementById('slcp-window')?.style.display !== 'flex') return;
        import('../ui/ui-chat.js').then(ui => ui.updateMsgCount(getActiveSession(false)));
    };
    for (const event of ['slcp-settings-updated', 'slcp-context-pins-updated', 'slcp-session-updated'])
        document.addEventListener(event, refreshContextCount);
    const menu = document.getElementById('slcp-menu-panel');
    const groups = {};
    for (const [key, title] of [
        ['managers', 'Manage story material'],
        ['context', 'Understand AI references'],
        ['history', 'Review and find'],
    ]) {
        const group = el('section', null, 'slcp-menu-section');
        group.append(el('div', t(title), 'slcp-menu-section-title'));
        groups[key] = group;
    }
    const menuLabel = (label, description) => {
        const copy = el('span', null, 'slcp-menu-copy');
        copy.append(el('span', t(label), 'slcp-menu-label'), el('small', t(description), 'slcp-menu-description'));
        return copy;
    };
    const existing = (id, label, name, group, description) => {
        const button = document.getElementById(id);
        if (!button) return;
        button.replaceChildren(icon(name), menuLabel(label, description));
        groups[group].append(button);
    };
    existing('slcp-fav-btn', 'Favorites', 'pin', 'history', 'View messages you have starred.');
    existing('slcp-menu-char-item', 'Character Manager', 'user', 'managers', 'View and edit character cards.');
    existing('slcp-menu-lb-item', 'Lorebook Manager', 'book', 'managers', 'View and edit lorebook entries.');
    existing('slcp-menu-journal-item', 'Journal', 'history', 'history', 'Review changes, proposals, and undo history.');
    const addMenu = (label, name, group, description, run) => {
        const button = action(
            '',
            async () => {
                setCopilotMenuOpen(false);
                await run();
            },
            'slcp-menu-item',
        );
        button.append(icon(name), menuLabel(label, description));
        groups[group].append(button);
    };
    addMenu('Memory Manager', 'memory', 'managers', 'Manage information remembered by Copilot.', () => openMemoryManager());
    existing('slcp-menu-prompt-item', 'Prompt Manager', 'file', 'managers', 'View and edit SillyTavern preset prompts.');
    addMenu('Lorebook Knowledge Graph', 'graph', 'context', 'See inferred connections between lorebook entries (no AI request).', () =>
        import('./feature-lorebook-graph.js').then((m) => m.openLorebookGraph()),
    );
    addMenu('Activation Inspector', 'activity', 'context', 'See why lorebook entries were activated or not.', () =>
        import('./feature-activation-inspector.js').then((m) => m.openActivationInspector()),
    );
    addMenu('Context Pins', 'pin', 'context', 'Always include selected reference material in Copilot requests.', () => openContextPins());
    addMenu('Command Palette', 'terminal', 'history', 'Search conversations and open tools by name.', () => openCommandPalette());
    addMenu('Sessions & Tags', 'tag', 'history', 'Organize Copilot conversations with tags.', () => openSessionOrganizer());

    if (menu) {
        menu.replaceChildren(...Object.values(groups));
        menu.addEventListener('click', event => {
            const item = event.target.closest?.('.slcp-menu-item');
            if (item && !item.disabled) setCopilotMenuOpen(false);
        }, { capture: true });
    }
    const menuTrigger = document.getElementById('slcp-menu-trigger');
    menu?.setAttribute('role', 'menu');
    menuTrigger?.setAttribute('aria-haspopup', 'menu');
    menuTrigger?.setAttribute('aria-expanded', 'false');
    for (const button of menu?.querySelectorAll('button') || []) button.setAttribute('role', 'menuitem');
    menuTrigger?.addEventListener('click', (event) => {
        const bounds = menuTrigger.getBoundingClientRect(),
            windowBounds = menuTrigger.closest('.slcp-window')?.getBoundingClientRect();
        if (menu)
            menu.style.maxHeight =
                Math.max(
                    120,
                    Math.min(
                        innerHeight - bounds.bottom - 14,
                        (windowBounds?.bottom || innerHeight) - bounds.bottom - 12,
                    ),
                ) + 'px';
        menuTrigger.setAttribute('aria-expanded', String(menu?.classList.contains('open')));
        if (event.detail === 0 && menu?.classList.contains('open')) menu.querySelector('button')?.focus();
    });
    menu?.addEventListener('keydown', (event) => {
        const buttons = [...menu.querySelectorAll('button')],
            index = buttons.indexOf(document.activeElement);
        if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
            event.preventDefault();
            buttons[
                event.key === 'Home'
                    ? 0
                    : event.key === 'End'
                      ? buttons.length - 1
                      : (index + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length
            ]?.focus();
        }
        if (event.key === 'Escape') {
            event.preventDefault();
            event.stopPropagation();
            setCopilotMenuOpen(false);
            menuTrigger?.focus();
        }
    });
    document
        .getElementById('slcp-new-sess-btn')
        ?.after(
            localizedAction('Organize Sessions', () => openSessionOrganizer(), 'slcp-sess-new-btn'),
        );
    const memoryPane = document.getElementById('slcp-sp-memory-list-group');
    if (memoryPane) {
        const button=localizedAction('Open Memory Manager', () => openMemoryManager());
        button.classList.add('slcp-memory-open-btn');
        memoryPane.querySelector('.slcp-sp-group-title')?.after(button);
    }
    const updateViewport = () => {
        const viewport = window.visualViewport;
        document.documentElement.style.setProperty(
            '--slcp-viewport-height',
            (viewport?.height || window.innerHeight) + 'px',
        );
        document.documentElement.style.setProperty('--slcp-viewport-top', (viewport?.offsetTop || 0) + 'px');
    };
    window.visualViewport?.addEventListener('resize', updateViewport);
    window.visualViewport?.addEventListener('scroll', updateViewport);
    window.addEventListener('resize', updateViewport);
    updateViewport();
    let scheduled = false;
    const addPins = () => {
        scheduled = false;
        if (!getSettings().enabled || !getSettings().slothRoleplayPins) return;
        const ctx = SillyTavern.getContext(), pins = getContextPins();
        for (const message of document.querySelectorAll('#chat .mes[mesid]')) {
            const controls = message.querySelector('.mes_buttons');
            if (!controls) continue;
            const old = controls.querySelector('.slcp-rp-pin');
            const record = ctx.chat?.[Number(message.getAttribute('mesid'))];
            const pinned = pins.some(
                (pin) =>
                    pin.type === 'roleplay' &&
                    record &&
                    (pin.source.stamp
                        ? String(record.send_date ?? '') === pin.source.stamp &&
                          record.name === pin.source.name
                        : record.mes === pin.source.original && record.name === pin.source.name),
            );
            if (old) {
                syncPinButton(old, pinned);
                continue;
            }
            const button = action(
                '',
                () => {
                    const pinned = toggleRoleplayPin(Number(message.getAttribute('mesid')));
                    copilotNotice?.success(pinned ? 'Message pinned to Copilot context.' : 'Message unpinned.');
                },
                'mes_button slcp-rp-pin',
            );
            syncPinButton(button, pinned);
            controls.append(button);
        }
    };
    document.addEventListener('slcp-context-pins-updated', () => {
        addPins();
        const pins = getContextPins(), session = getActiveSession(false);
        for (const button of document.querySelectorAll('.slcp-copilot-pin')) {
            const pinned = pins.some(pin => pin.type === 'copilot' && pin.source.sessionId === session?.id && pin.source.messageId === button.dataset.messageId);
            syncPinButton(button, pinned);
        }
        for (const button of document.querySelectorAll('.slcp-picker-pin')) {
            const record = SillyTavern.getContext().chat?.[Number(button.dataset.index)];
            syncPinButton(button, !!record && pins.some(pin => pin.type === 'roleplay' && (pin.source.stamp
                ? pin.source.stamp === String(record.send_date ?? '') && pin.source.name === record.name
                : pin.source.original === record.mes && pin.source.name === record.name)));
        }
    });
    document.addEventListener('slcp-session-updated', () => syncMessageContextPins());
    const schedulePins = () => {
        if (scheduled || !isCopilotDataReady() || !getSettings().enabled || !getSettings().slothRoleplayPins) return;
        scheduled = true;
        requestAnimationFrame(addPins);
    };
    let pinsEnabled = !!getSettings().slothRoleplayPins && !!getSettings().enabled;
    document.addEventListener('slcp-settings-updated', () => {
        const enabled = !!getSettings().slothRoleplayPins && !!getSettings().enabled;
        if (enabled === pinsEnabled) return;
        pinsEnabled = enabled;
        if (enabled) ensureCopilotData().then(schedulePins).catch(() => {});
        else document.querySelectorAll('#chat .slcp-rp-pin').forEach(button => button.remove());
    });
    if (pinsEnabled) ensureCopilotData().then(schedulePins).catch(() => {});
    document.addEventListener('slcp-data-status', () => { if (isCopilotDataReady()) schedulePins(); });
    const ctx = SillyTavern.getContext(),
        types = ctx.event_types || ctx.eventTypes || {};
    for (const name of ['MESSAGE_RECEIVED', 'MESSAGE_SENT', 'MESSAGE_DELETED', 'MESSAGE_EDITED', 'MESSAGE_UPDATED', 'MESSAGE_SWIPED', 'CHAT_CHANGED', 'USER_MESSAGE_RENDERED', 'CHARACTER_MESSAGE_RENDERED', 'MORE_MESSAGES_LOADED'])
        if (types[name])
            ctx.eventSource?.on(types[name], (index) => {
                try {
                    if (!isCopilotDataReady() || !getSettings().enabled) return;
                    if (getCopilotData().contextPins?.length) syncMessageContextPins(name === 'MESSAGE_SWIPED' ? { roleplaySwipedIndex: Number(index) } : {});
                    expireTemporaryMemories();
                    schedulePins();
                } catch (error) {
                    console.warn('ST-Copilot: memory expiration could not be recorded', error);
                }
            });
    setupCommandPalette();
}
