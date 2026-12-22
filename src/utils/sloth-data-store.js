// Per-user auxiliary data, deliberately independent of host settings serialization.
export const DATA_FILE = 'sloth_copilot-data-v1.json';
export const DATA_PATH = '/user/files/' + DATA_FILE;
export const DATA_FORMAT = 'copilot-sloth-data-v1';
export const DATA_KEYS = Object.freeze(['memories','memoryChatClocks','stats','contextPins','sessionTags','starredMessages','sessions']);
const clone = value => JSON.parse(JSON.stringify(value));
const obj = value => !!value && typeof value === 'object' && !Array.isArray(value);
function ordered(value) {
    if (Array.isArray(value)) return value.map(ordered);
    if (obj(value)) return Object.fromEntries(Object.keys(value).sort().map(key => [key, ordered(value[key])]));
    return value;
}
const canonical = value => JSON.stringify(ordered(value));
const same = (a,b) => canonical(a) === canonical(b);
export function emptyData() {
    return {memories:{},memoryChatClocks:{},stats:{g:{},c:{},ch:{}},contextPins:[],sessionTags:{},starredMessages:{},sessions:{}};
}
function meaningful(key,value) {
    if (key === 'stats') return obj(value) && Object.values(value).some(v => obj(v) ? Object.keys(v).length : !!v);
    return (Array.isArray(value) || obj(value)) && Object.keys(value).length > 0;
}
function normalize(data) {
    if (!obj(data)) throw new Error('Invalid Copilot data.');
    const result = {...emptyData(), ...clone(data)};
    for (const key of DATA_KEYS) {
        if (key === 'contextPins' ? !Array.isArray(result[key]) : !obj(result[key])) throw new Error('Invalid Copilot data field: ' + key);
    }
    for (const key of ['g','c','ch']) {
        if (result.stats[key] === undefined) result.stats[key] = {};
        if (!obj(result.stats[key])) throw new Error('Invalid statistics data.');
    }
    return result;
}
function validate(value) {
    if (value === null) return null;
    if (!obj(value) || value.format !== DATA_FORMAT || !Number.isSafeInteger(value.revision) || value.revision < 1 ||
        typeof value.writeId !== 'string' || !value.writeId || !obj(value.data) ||
        (value.legacyDigests !== undefined && !obj(value.legacyDigests))) throw new Error('Invalid Copilot data file.');
    normalize(value.data);
    return value;
}
async function digest(value) {
    try {
        if (!globalThis.crypto?.subtle) return null;
        const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(canonical(value)));
        return [...new Uint8Array(hash)].map(v => v.toString(16).padStart(2,'0')).join('');
    } catch { return null; }
}
function newId() {
    return globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + '-' + Math.random().toString(36).slice(2) + '-' + Math.random().toString(36).slice(2);
}
const freeze = value => { if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); } return value; };
const EMPTY = freeze(emptyData());

export function createDataStore({source, read, readLegacy, write, saveHost, withLock = work => work(), onStatus = () => {}, debounceMs = 700}) {
    let host = null, data = null, base = null, attempt = null, loading = null, writing = null, timer = null;
    let changed = 0, saved = 0, state = 'unloaded', error = null;
    const status = () => ({state, ready: !!data, exportable: !!(data || attempt), unsaved: changed !== saved || !!attempt, error: error?.message || ''});
    const notify = (next, failure = null) => {
        const before = state, beforeError = error;
        state = next; error = failure;
        if (before !== next || beforeError !== failure) onStatus(status());
    };
    const assertHost = () => { if (source() !== host) throw new Error('Copilot settings context changed. Reload before saving.'); };
    const legacy = () => Object.fromEntries(DATA_KEYS.filter(key => Object.hasOwn(host,key) && host[key] !== undefined).map(key => [key, clone(host[key])]));
    async function confirmLegacy(remote) {
        const current = legacy(), removable = [];
        normalize(current);
        for (const [key,value] of Object.entries(current)) {
            if (meaningful(key,value) && !same(value,remote.data[key])) {
                const fingerprint = await digest(value);
                if (!fingerprint || remote.legacyDigests?.[key] !== fingerprint) throw new Error('Legacy settings differ from the saved Copilot data. Both copies were retained.');
            }
            removable.push(key);
        }
        assertHost();
        // Do not remove a value that changed while a read or digest was in flight.
        for (const key of removable) if (!same(host[key],current[key])) throw new Error('Legacy settings changed during migration. Both copies were retained.');
        let modified = host.slothDataFormat !== 1;
        for (const key of removable) { delete host[key]; modified = true; }
        if (modified) { host.slothDataFormat = 1; saveHost(); }
    }
    async function writeChecked(payload) {
        assertHost();
        attempt = payload;
        await write(payload);
        const remote = validate(await read());
        assertHost();
        if (!same(remote,payload)) throw new Error('Copilot data read-back did not match the saved snapshot.');
        base = remote; attempt = null;
    }
    async function reconcileAttempt(remote) {
        if (attempt && same(remote,attempt)) { base = remote; attempt = null; return true; }
        return false;
    }
    async function initialize() {
        host ||= source();
        assertHost();
        notify('loading');
        return withLock(async () => {
            let remote = validate(await read());
            assertHost();
            await reconcileAttempt(remote);
            if (host.slothFileMigrationPending && readLegacy) {
                if (remote === null) {
                    const previous = validate(await readLegacy());
                    assertHost();
                    if (previous) {
                        if (validate(await read()) !== null) throw new Error('Copilot data appeared on another device.');
                        await writeChecked(previous);
                        remote = base;
                    }
                }
                if (remote || host.slothDataFormat !== 1) {
                    delete host.slothFileMigrationPending;
                    saveHost();
                }
            }
            const current = legacy();
            normalize(current);
            if (remote === null && host.slothDataFormat === 1) throw new Error('The linked Copilot data file is missing. Nothing was overwritten.');
            if (remote === null && Object.entries(current).some(([key,value]) => meaningful(key,value))) {
                const legacyDigests = {};
                for (const [key,value] of Object.entries(current)) { const hash = await digest(value); if (hash) legacyDigests[key] = hash; }
                assertHost();
                for (const [key,value] of Object.entries(current)) if (!same(host[key],value)) throw new Error('Legacy settings changed during migration.');
                // Preserve every legacy value, including old session recovery data.
                const payload = {format:DATA_FORMAT,revision:1,writeId:newId(),legacyDigests,data:normalize(current)};
                // A different device may have created a file while we prepared the snapshot.
                if (validate(await read()) !== null) throw new Error('Copilot data appeared on another device during migration.');
                await writeChecked(payload); remote = base;
            }
            if (remote) {
                await confirmLegacy(remote);
                data = normalize(remote.data); base = remote;
            } else { data = emptyData(); base = null; attempt = null; }
            notify('ready');
            return data;
        });
    }
    async function ensure() {
        if (data) { assertHost(); return data; }
        if (loading) return loading;
        loading = initialize().catch(failure => { notify('error',failure); throw failure; }).finally(() => { loading = null; });
        return loading;
    }
    async function drain() {
        assertHost();
        return withLock(async () => {
            while (changed !== saved || attempt) {
                const generation = changed, snapshot = normalize(data);
                const remote = validate(await read());
                assertHost();
                const recovered = await reconcileAttempt(remote);
                if (!recovered && !same(remote,base)) throw new Error('Copilot data changed on another device. Unsaved changes are retained; no overwrite was attempted.');
                if (recovered) await confirmLegacy(base);
                else if (attempt) attempt = null;
                if (base && same(snapshot,normalize(base.data))) { saved = generation; continue; }
                if (!base && !Object.entries(snapshot).some(([key,value]) => meaningful(key,value))) { saved = generation; attempt = null; continue; }
                const payload = {format:DATA_FORMAT,revision:(base?.revision||0)+1,writeId:newId(),legacyDigests:base?.legacyDigests||{},data:snapshot};
                await writeChecked(payload);
                await confirmLegacy(base);
                saved = generation;
            }
            return true;
        });
    }
    function flush() {
        if (timer !== null) { clearTimeout(timer); timer = null; }
        if (!data) return Promise.reject(new Error('Copilot data has not been loaded.'));
        if (writing) return writing;
        if (changed === saved && !attempt) return Promise.resolve(true);
        notify('saving');
        writing = drain().then(result => { notify('ready'); return result; }).catch(failure => { notify('unsaved',failure); return false; }).finally(() => {
            writing = null;
            if (state === 'ready' && changed !== saved) schedule();
        });
        return writing;
    }
    function schedule() {
        if (timer !== null) clearTimeout(timer);
        timer = setTimeout(() => { timer = null; void flush(); },debounceMs);
    }
    function markDirty() {
        if (!data) throw new Error('Copilot data is not available. Reload or retry before editing.');
        assertHost();
        changed++;
        if (state === 'unsaved') { onStatus(status()); return; }
        notify('saving');
        if (!writing) schedule();
    }
    function exportDraft() {
        if (!data && !attempt) return null;
        return {format:DATA_FORMAT,expectedRevision:base?.revision||0,exportedAt:new Date().toISOString(),data:clone(data||attempt.data)};
    }
    return {ensure, get:()=>data||EMPTY, isReady:()=>!!data, status, markDirty, flush, retry:()=>data?flush():ensure(), exportDraft};
}

function headers() {
    const value = globalThis.SillyTavern?.getContext()?.getRequestHeaders?.();
    if (!value) throw new Error('SillyTavern file API is unavailable.');
    return {...value,'Content-Type':'application/json'};
}
async function post(url, body) {
    const result = await fetch(url,{method:'POST',headers:headers(),body:JSON.stringify(body),cache:'no-store'});
    if (!result.ok || result.redirected) throw new Error('Copilot data request failed: HTTP '+result.status);
    return result.json();
}
export async function readServerData(path = DATA_PATH) {
    const verified = await post('/api/files/verify',{urls:[path]});
    if (verified?.[path] === false) return null;
    if (verified?.[path] !== true) throw new Error('Could not verify the Copilot data path.');
    const result = await fetch(path,{headers:headers(),cache:'no-store'});
    if (!result.ok || result.redirected) throw new Error('Could not read Copilot data: HTTP '+result.status);
    return result.json();
}
export async function writeServerData(payload) {
    const bytes = new TextEncoder().encode(JSON.stringify(payload));
    let binary = '';
    for (let i=0;i<bytes.length;i+=32768) binary += String.fromCharCode(...bytes.subarray(i,i+32768));
    const saved = await post('/api/files/upload',{name:DATA_FILE,data:btoa(binary)});
    if (saved?.path !== DATA_PATH && saved?.path !== DATA_PATH.slice(1)) throw new Error('Unexpected Copilot data save path.');
}
export function withDataLock(work) {
    const locks = globalThis.navigator?.locks;
    return typeof locks?.request === 'function' ? locks.request(DATA_FILE,work) : work();
}
