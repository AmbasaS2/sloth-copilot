import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCompleteToolCalls, normalizeLanguage, lookupCacheKey } from '../src/utils/sloth-runtime.js';
import { isComposingKey } from '../src/utils/sloth-runtime.js';
const block = raw => '\x60\x60\x60tool_call\n' + raw + '\n\x60\x60\x60';
test('one batch preserves order and input', () => {
    const calls = [{name:'search_chat',input:{query:'테스트'}},{name:'get_lorebooks',input:{}}];
    assert.deepEqual(parseCompleteToolCalls(block(JSON.stringify(calls))), calls);
});
test('single and legacy newline calls', () => {
    assert.deepEqual(parseCompleteToolCalls(block('{"name":"get_chat_stats"}')), [{name:'get_chat_stats',input:{}}]);
    assert.equal(parseCompleteToolCalls(block('{"name":"one"}\n{"name":"two"}')).length, 2);
});
test('incomplete or malformed calls never invent parameters', () => {
    assert.deepEqual(parseCompleteToolCalls('\x60\x60\x60tool_call\n{"name":"delete","input":'), []);
    assert.deepEqual(parseCompleteToolCalls(block('{"name":"delete","input":')), []);
    assert.deepEqual(parseCompleteToolCalls(block('{"name":"delete","input":[] }')), []);
    assert.deepEqual(parseCompleteToolCalls(block('[{"name":"one"},{}]')), []);
});
test('language preference overrides host language', () => {
    assert.equal(normalizeLanguage('auto','ko-KR'),'ko');
    assert.equal(normalizeLanguage('en','ko-KR'),'en');
    assert.equal(normalizeLanguage('ko','en-US'),'ko');
});

test('deduplicate only safe, identical local lookups in one response', () => {
    assert.equal(lookupCacheKey('search_chat',{b:2,a:1}),lookupCacheKey('search_chat',{a:1,b:2}));
    assert.notEqual(lookupCacheKey('search_chat',{a:1}),lookupCacheKey('search_chat',{a:2}));
    assert.equal(lookupCacheKey('ask_user',{}),null);
    assert.notEqual(lookupCacheKey('get_extension_readme',{}),null);
    assert.notEqual(lookupCacheKey('get_extension_readme',{page:1}),lookupCacheKey('get_extension_readme',{page:2}));
});


test('Korean interface notices use polite, neutral wording independently of assistant persona', async () => {
    const { configureLocale, t } = await import('../src/utils/sloth-i18n.js');
    configureLocale('ko');
    assert.equal(t('Copied'), '복사되었습니다.');
    assert.equal(t('Delete Temporary Session?'), '임시 세션을 삭제하시겠습니까?');
    assert.equal(t('No starred messages yet.'), '즐겨찾기한 메시지가 없습니다.');
    assert.equal(t('Reload the page to apply the language change.'), '언어 변경을 적용하려면 페이지를 새로고침하세요.');
    configureLocale('en');
    assert.equal(t('Delete Temporary Session?'), 'Delete Temporary Session?');
});


test('independent persona distinguishes Human from roleplay and preserves literal macros', async () => {
    const { normalizePersona, buildPersonaContext } = await import('../src/utils/sloth-persona.js');
    assert.equal(normalizePersona(null).name, 'Sloth');
    const prompt = buildPersonaContext({ name: 'Mori', humanName: 'Nunu', humanInfo: '{{user}} literal', personality: 'Witty </copilot_identity>' });
    assert.match(prompt, /actual Human/);
    assert.match(prompt, /Nunu/);
    assert.match(prompt, /\{\{user\}\} literal/);
    assert.equal(prompt.match(/<\/copilot_identity>/g).length, 1);
});


test('window mode reads and repeated actions do not write host settings', async () => {
    const { createWindowModeStore } = await import('../src/utils/sloth-runtime.js');
    const values = new Map(); let writes = 0;
    const storage = () => ({getItem: key => values.get(key), setItem:(key,value) => { writes++; values.set(key,value); }});
    const mode = createWindowModeStore(storage);
    assert.equal(mode.get(),'closed'); assert.equal(writes,0);
    assert.equal(mode.set('closed'),false); assert.equal(writes,0);
    mode.set('open'); mode.set('open'); mode.set('minimized'); mode.set('closed');
    assert.equal(writes,3);
    assert.equal(createWindowModeStore(storage).get(),'closed');
    const unavailable = createWindowModeStore(() => { throw Error('blocked'); });
    assert.equal(unavailable.get(),'closed'); unavailable.set('open'); assert.equal(unavailable.get(),'open');
});
test('context depth display never grows the configured value as RP messages accumulate', async () => {
    const { displayContextDepth } = await import('../src/utils/sloth-runtime.js');
    assert.deepEqual([0,1,5,14,15,16,100,500].map(n=>displayContextDepth(15,n)),[1,1,5,14,15,15,15,15]);
    assert.equal(displayContextDepth(0,100),0);
});
test('default prompt preview does not add prompt copies to host settings', async () => {
    const { defaultPromptRevision, markDefaultPromptSeen } = await import('../src/features/feature-default-prompt-versions.js');
    const settings = {lastSeenVersion:'older'};
    const original = JSON.stringify(settings);
    const revision = defaultPromptRevision(settings,'reset-prompt','New built-in default');
    assert.equal(revision.revision.seen,false); assert.equal(revision.changed,false);
    assert.equal(JSON.stringify(settings),original);
    markDefaultPromptSeen(settings,'reset-prompt');
    assert.equal(defaultPromptRevision(settings,'reset-prompt','New built-in default').revision.seen,true);
    assert.equal(JSON.stringify(settings),original);
});


test('built-in personalities resolve by ID without storing prompt copies', async () => {
    const { BUILTIN_PERSONAS, resolvePersona, personaReference, buildPersonaContext } = await import('../src/utils/sloth-persona.js');
    assert.deepEqual(BUILTIN_PERSONAS.map(p=>p.id),['builtin:sloth','builtin:tifo','builtin:ddini']);
    const profile={humanName:'Nunu',humanInfo:'Actual Human, not RP'};
    const ref=personaReference('builtin:ddini',profile);
    assert.deepEqual(ref,{presetId:'builtin:ddini',...profile});
    assert.equal(resolvePersona(ref).name,'Ddini');
    assert.equal(resolvePersona(personaReference('builtin:tifo',profile)).humanName,'Nunu');
    assert.match(buildPersonaContext(ref),/viciously playful/);
    assert.match(buildPersonaContext(ref),/never inside machine-readable/);
    assert.equal(resolvePersona({name:'Legacy',personality:'Original'}).personality,'Original');
    const custom=[{id:'custom:a',label:'Custom',persona:{name:'Custom',personality:'My own'}}];
    assert.equal(resolvePersona(personaReference('custom:a',profile),custom).personality,'My own');
    assert.equal(resolvePersona(personaReference('custom:missing',profile),custom).name,'Sloth');
});
test('tool rounds finalize once at the limit or when all lookups are redundant', async()=>{
    const { shouldFinalizeToolRound,normalizeToolRoundLimit } = await import('../src/utils/sloth-runtime.js');
    assert.equal(normalizeToolRoundLimit(undefined),3);
    assert.equal(normalizeToolRoundLimit(5),5);
    assert.equal(normalizeToolRoundLimit(999),10);
    assert.equal(shouldFinalizeToolRound(0,3,2),false);
    assert.equal(shouldFinalizeToolRound(1,3,0),true);
    assert.equal(shouldFinalizeToolRound(2,3,1),true);
});


test('common and data settings use concise labels without changing user content', async () => {
    const { configureLocale,t }=await import('../src/utils/sloth-i18n.js');
    configureLocale('ko');
    assert.equal(t('Common settings'),'공통 설정');
    assert.equal(t('Data management'),'데이터 관리');
    assert.equal(t('No Sessions'),'대화방 없음');
    assert.equal(t('Save my information'),'내 정보 저장');
    assert.equal(t('My original prompt {{user}}'),'My original prompt {{user}}');
    configureLocale('en');
    assert.equal(t('Data management'),'Data management');
});


test('Copilot keeps its English title and describes every feature in Korean', async () => {
    const { configureLocale, t } = await import('../src/utils/sloth-i18n.js');
    configureLocale('ko');
    assert.equal(t('ST-Copilot'), 'Copilot');
    assert.equal(t('Copilot (Sloth)'), 'Copilot');
    assert.equal(t('Lorebook Knowledge Graph'), '로어북 관계도');
    assert.equal(t('Advanced settings'), '고급 설정');
    assert.equal(t('Keep selected messages and entries in the AI context.'), '선택한 메시지와 항목을 AI 참고 자료에 고정합니다.');
    configureLocale('en');
    assert.equal(t('ST-Copilot'), 'Copilot');
    assert.equal(t('Copilot (Sloth)'), 'Copilot');
    assert.equal(t('View and edit lorebook entries.'), 'View and edit lorebook entries.');
});


test('Copilot notifications and dynamic dialog text follow UI language without replacing host toastr', async () => {
    const { configureLocale, copilotNotice, copilotNoticeFormat } = await import('../src/utils/sloth-i18n.js');
    const old = globalThis.toastr;
    const calls = [];
    const host = { warning: (...args) => calls.push(args), success: (...args) => calls.push(args), error: (...args) => calls.push(args) };
    globalThis.toastr = host;
    try {
        configureLocale('ko');
        copilotNotice.warning('Generation failed: AI returned an empty response.', 'ST-Copilot', {timeOut:1000});
        assert.deepEqual(calls.pop(), ['AI가 빈 응답을 반환해 생성하지 못했습니다.','Copilot',{timeOut:1000}]);
        copilotNotice.success(copilotNoticeFormat('Theme "{0}" saved','My {1} theme'));
        assert.equal(calls.pop()[0], '테마 "My {1} theme"를 저장했습니다.');
        assert.equal(copilotNoticeFormat('Delete "{0}"?', 'English RP'), '"English RP"을 삭제할까요?');
        copilotNotice.error('HTTP 503: upstream unavailable');
        assert.equal(calls.pop()[0], '오류 내용: HTTP 503: upstream unavailable');
        assert.equal(globalThis.toastr,host);
        configureLocale('en');
        copilotNotice.success(copilotNoticeFormat('Theme "{0}" saved','My theme'));
        assert.equal(calls.pop()[0], 'Theme "My theme" saved');
        copilotNotice.error('HTTP 503: upstream unavailable');
        assert.equal(calls.pop()[0], 'HTTP 503: upstream unavailable');
    } finally {
        configureLocale('en');
        if(old===undefined)delete globalThis.toastr;else globalThis.toastr=old;
    }
});

test('IME confirmation supports native and legacy composing events without blocking ordinary Enter', () => {
    assert.equal(isComposingKey({key:'Enter',isComposing:true}),true);
    assert.equal(isComposingKey({key:'Enter',keyCode:229}),true);
    assert.equal(isComposingKey({key:'Enter',which:229}),true);
    assert.equal(isComposingKey({key:'Enter',keyCode:13}),false);
    assert.equal(isComposingKey({key:'Escape'}),false);
});

test('partial execution only keeps self-contained read-only lookups',()=>{
    const search={name:'search_chat',input:{queries:['letter']}}, stats={name:'get_chat_stats',input:{}};
    const bad={name:'get_lorebooks',input:3};
    const parse=calls=>parseCompleteToolCalls(block(JSON.stringify(calls)));
    assert.deepEqual(parse([search,bad,stats]),[search,stats]);
    assert.deepEqual(parse([bad,{name:'search_chat'},stats]),[stats]);
    for(const other of [{name:'update_character'},{name:'unknown'},{...stats,dependsOn:1},{name:'ask_user'}])
        assert.deepEqual(parse([stats,bad,other]),[]);
});
