import test from 'node:test';
import assert from 'node:assert/strict';
import { copyPreferences, prepareSettings, upstreamShortcut } from '../src/utils/namespace.js';
import { createDataStore, emptyData, DATA_FORMAT } from '../src/utils/sloth-data-store.js';

test('copy preferences once, preserving both the source and existing destinations', () => {
    const items = new Map([['scp-icon-position', 'first'], ['scp-win-pos', 'old'], ['slcp-win-pos', 'new']]);
    const storage = { get length() { return items.size; }, key: i => [...items.keys()][i], getItem: k => items.get(k) ?? null, setItem: (k,v) => items.set(k,v) };
    copyPreferences(storage);
    items.set('scp-icon-position', 'second');
    copyPreferences(storage);
    assert.equal(items.get('slcp-icon-position'), 'first');
    assert.equal(items.get('slcp-win-pos'), 'new');
    assert.equal(items.get('scp-win-pos'), 'old');
});

test('settings use a deep copy and a separate write target', () => {
    const root = { st_copilot: { profiles: { marker: 'pine' } } };
    let writes = 0;
    const ctx = {extensionSettings: root, saveSettingsDebounced: () => writes++};
    prepareSettings(ctx);
    root.sloth_copilot.profiles.marker = 'cedar';
    prepareSettings(ctx);
    assert.equal(writes, 1);
    assert.equal(root.st_copilot.profiles.marker, 'pine');
    assert.equal(root.sloth_copilot.profiles.marker, 'cedar');
});

test('legacy data file is copied once and requires a matching read-back', async () => {
    for (const fail of [true, false]) {
        let target = null, writes = 0;
        const settings = { slothDataFormat: 1, slothFileMigrationPending: true };
        const source = {format: DATA_FORMAT, revision: 7, writeId: 'fixture', data: emptyData()};
        const make = () => createDataStore({
            source: () => settings, readLegacy: async () => structuredClone(source),
            read: async () => structuredClone(target), saveHost() {},
            write: async value => { writes++; target = structuredClone(value); if (fail) target.revision++; },
        });
        if (fail) {
            await assert.rejects(make().ensure(), /read-back/);
            assert.equal(settings.slothFileMigrationPending, true);
        } else {
            await make().ensure();
            await make().ensure();
            assert.deepEqual(target, source);
            assert.equal(settings.slothFileMigrationPending, undefined);
        }
        assert.equal(writes, 1);
        assert.equal(source.revision, 7);
    }
});

test('the original keeps the shared shortcut and different shortcuts remain independent', () => {
    const settings = {enabled:true,hotkeyEnabled:true,hotkey:'Alt+Shift+C'};
    globalThis.document = { getElementById: id => id === 'scp-window' ? {style:{}} : null };
    globalThis.SillyTavern = { getContext: () => ({extensionSettings:{st_copilot:settings}}) };
    try {
        const e = {key:'c',shiftKey:true,altKey:true,ctrlKey:false,metaKey:false};
        assert.equal(upstreamShortcut(e), true);
        assert.equal(upstreamShortcut({...e,key:'j'}), false);
        settings.enabled = false;
        assert.equal(upstreamShortcut(e), false);
    } finally {
        delete globalThis.SillyTavern;
        delete globalThis.document;
    }
});
