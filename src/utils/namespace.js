import { EXT_NAME } from '../constants.js';

const legacy = 'st_copilot';
const browserKeys = [
    'scp-win-pos', 'scp-icon-position', 'scp-window-mode-v1', 'scp-default-prompt-seen-v1',
    'scp-changelog-seen-v1', 'st-copilot:context-tree', 'st-copilot:context-nav-width',
    'st-copilot:context-scroll', 'st_copilot:graph-inspector-preferences',
];

export function copyPreferences(storage) {
    const marker = EXT_NAME + ':preferences-v1';
    if (!storage || storage.getItem(marker) === '1') return;
    const keys = [...browserKeys];
    for (let i = 0; i < storage.length; i++) {
        const key = storage.key(i);
        if (key?.startsWith('st-copilot:journal:v1:')) keys.push(key);
    }
    for (const key of keys) {
        const next = key.replace(/^scp-/, 'slcp-').replace(/^st[-_]copilot:/, EXT_NAME + ':');
        const value = storage.getItem(key);
        if (value === null || storage.getItem(next) !== null) continue;
        storage.setItem(next, value);
        if (storage.getItem(next) !== value) throw new Error('Preference copy failed.');
    }
    storage.setItem(marker, '1');
}

export function prepareSettings(ctx) {
    try { copyPreferences(globalThis.localStorage); }
    catch { console.warn('Copilot preferences could not be copied. Original preferences were retained.'); }
    const root = ctx.extensionSettings;
    if (Object.hasOwn(root, EXT_NAME) || !root[legacy]) return;
    if (typeof root[legacy] !== 'object' || Array.isArray(root[legacy])) throw new Error('Invalid legacy Copilot settings.');
    const copy = structuredClone(root[legacy]);
    copy.slothFileMigrationPending = true;
    root[EXT_NAME] = copy;
    // The host does not persist settings while loading extensions. Check the
    // first acknowledged save and leave the source untouched on any error.
    const updated = ctx.eventTypes?.SETTINGS_UPDATED;
    if (updated) ctx.eventSource.once(updated, async () => {
        const expected = JSON.stringify(copy);
        try {
            const response = await fetch('/api/settings/get', { method: 'POST', cache: 'no-store', headers: ctx.getRequestHeaders(), body: '{}' });
            if (!response.ok || response.redirected) throw new Error();
            const { settings } = await response.json();
            const stored = JSON.parse(settings).extension_settings?.[EXT_NAME];
            if (JSON.stringify(stored) !== expected && JSON.stringify(stored) !== JSON.stringify(copy)) throw new Error();
        } catch {
            globalThis.toastr?.warning('Could not verify the Copilot settings copy. The original settings are still available.');
        }
    });
    ctx.saveSettingsDebounced();
}

// Only one listener should handle an identical shortcut on the shared document.
export function upstreamShortcut(event) {
    const window = document.getElementById('scp-window');
    if (!window) return false;
    const options = globalThis.SillyTavern?.getContext()?.extensionSettings?.st_copilot;
    if (!options?.enabled) return false;
    return ['hotkey', 'ghostModeHotkey', 'searchHotkey'].some(name => {
        if (name === 'searchHotkey' && window.style.display === 'none') return false;
        if (!options[name + 'Enabled'] || typeof options[name] !== 'string') return false;
        const parts = options[name].toLowerCase().split('+').map(p => p.trim());
        return parts.at(-1) === event.key.toLowerCase() &&
            event.ctrlKey === (parts.includes('ctrl') || parts.includes('control')) &&
            event.altKey === parts.includes('alt') && event.shiftKey === parts.includes('shift') &&
            event.metaKey === (parts.includes('meta') || parts.includes('cmd'));
    });
}
