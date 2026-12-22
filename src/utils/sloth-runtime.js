// Only complete tool blocks may execute. Never invent missing input.
export function parseCompleteToolCalls(text) {
    const results = [];
    const valid = call => call && typeof call.name === 'string' && call.name.trim() &&
        (call.input === undefined || (call.input && typeof call.input === 'object' && !Array.isArray(call.input)));
    const add = value => {
        const calls = Array.isArray(value) ? value : [value];
        const complete = calls.every(valid);
        // Only a self-contained array of known, independent lookups can
        // tolerate an invalid sibling. Never split mutations or references.
        if (!complete && !calls.every(call => READ_ONLY_LOOKUPS.has(call?.name) &&
            Object.keys(call).every(k => k === 'name' || k === 'input'))) return;
        for (const call of calls) {
            if (!complete && (!valid(call) || !standaloneLookup(call))) continue;
            results.push({ name: call.name, input: call.input || {} });
        }
    };
    const re = /```tool_call[ \t]*\r?\n?([\s\S]*?)```/gi;
    for (const match of String(text || '').matchAll(re)) {
        const raw = match[1].trim();
        if (!raw) continue;
        try { add(JSON.parse(raw)); continue; } catch {}
        try { add(raw.split(/\r?\n/).filter(line => line.trim()).map(line => JSON.parse(line))); } catch {}
    }
    return results;
}
function standaloneLookup({name, input = {}}) {
    const text = value => typeof value === 'string' && !!value.trim();
    const list = values => Array.isArray(values) && values.length > 0 && values.every(text);
    if ('dependsOn' in input || 'depends_on' in input || '$ref' in input) return false;
    switch (name) {
        case 'search_lorebook_entry':
        case 'search_chat': return input.queries !== undefined ? list(input.queries) : list(input.query) || text(input.query);
        case 'get_char_info': return list(input.fields);
        case 'get_extension_readme': return text(input.extension);
        default: return true;
    }
}
export function normalizeLanguage(preference, hostLanguage) {
    return String(preference === 'auto' || !preference ? hostLanguage || 'en' : preference).toLowerCase().startsWith('ko') ? 'ko' : 'en';
}

// IME confirmation must never trigger a Copilot or host keyboard shortcut.
export function isComposingKey(event) {
    return !!(event?.isComposing || event?.keyCode === 229 || event?.which === 229);
}

const READ_ONLY_LOOKUPS = new Set(['search_chat','search_lorebook_entry','get_lorebooks','get_char_info','get_chat_stats','get_recent_messages','get_extension_settings','get_extension_readme']);
function ordered(value) {
    if (Array.isArray(value)) return value.map(ordered);
    if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map(key => [key,ordered(value[key])]));
    return value;
}
export function lookupCacheKey(name, input) {
    return READ_ONLY_LOOKUPS.has(name) ? JSON.stringify([name,ordered(input || {})]) : null;
}

// Device-specific window mode is not a SillyTavern setting. Reading never writes.
export function createWindowModeStore(storage = () => globalThis.localStorage) {
    const key = 'slcp-window-mode-v1';
    const valid = value => ['closed','open','minimized'].includes(value);
    let mode;
    function get() {
        if (mode === undefined) {
            try { mode = storage()?.getItem(key); } catch {}
            if (!valid(mode)) mode = 'closed';
        }
        return mode;
    }
    function set(next) {
        if (!valid(next)) throw new Error('Invalid Copilot window mode');
        if (get() === next) return false;
        mode = next;
        try { storage()?.setItem(key,next); } catch {}
        return true;
    }
    return {get,set};
}
export function displayContextDepth(depth, messageCount) {
    const max = Math.max(1, Number(messageCount) || 0);
    const requested = Number.parseInt(depth ?? 15,10);
    return Math.min(max,Math.max(0,Number.isFinite(requested) ? requested : 15));
}

// Bound provider round-trips independently from the number of batched lookups.
export function normalizeToolRoundLimit(value) {
    const n=Number(value);
    return Number.isFinite(n)&&n>=1 ? Math.max(1,Math.min(10,Math.trunc(n))) : 3;
}
export function shouldFinalizeToolRound(round,maxRounds,novelCalls) {
    return round+1>=normalizeToolRoundLimit(maxRounds)||novelCalls===0;
}
