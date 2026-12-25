import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {spawn} from 'node:child_process';
const root=process.cwd(),prefix='/scripts/extensions/third-party/sloth-copilot/';
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'slcp-browser-'));
const counts={verify:0,read:0,upload:0,delete:0,unexpected:[],models:0,finalTools:null,toolResults:[]};
const files=new Map();
const parentId='sloth_copilot_sess_1000000000000_parent.json';
files.set(parentId,{_version:4,file_id:parentId,owner:{type:'character',id:'fixture.png'},chat_id_reference:'parent',bucket:{activeSessionId:'s1',sessions:[{id:'s1',name:'Saved conversation',created:1,messages:[{id:'m1',role:'user',content:'test',timestamp:1}]}]}});
const hostPublic=process.env.SCP_ST_PUBLIC;
const captureDir=process.env.SCP_CAPTURE_DIR;
const hostLinks=hostPublic?'<link rel="stylesheet" href="/fixture-host.css"><link rel="stylesheet" href="/fixture-mobile.css"><link rel="stylesheet" href="/css/fontawesome.min.css"><link rel="stylesheet" href="/css/solid.min.css"><link rel="stylesheet" href="/css/brands.min.css">':'';
const html='<!doctype html><meta charset="utf-8">'+hostLinks+'<style>:root{--SmartThemeBlurTintColor:rgba(245,245,239,.91);--SmartThemeBodyColor:#3f433c;--SmartThemeEmColor:#d8a8b3;--SmartThemeQuoteColor:#dcafb9;--SmartThemeBorderColor:#c4c5b9;--SmartThemeUserMesBlurTintColor:#e4e6dc;--SmartThemeBotMesBlurTintColor:#f6f2f2;--SmartThemeShadowColor:rgba(0,0,0,.25);--primaryFontFamily:Arial,sans-serif} body{font-family:Arial,sans-serif;font-size:14px;color:var(--SmartThemeBodyColor);background:var(--SmartThemeBlurTintColor)} #extensions_settings{width:280px;max-width:95vw} .menu_button{display:flex;align-items:center;justify-content:center;width:fit-content;padding:3px;box-sizing:border-box} .inline-drawer-header{display:flex;justify-content:space-between;align-items:center} .checkbox_label{display:flex;align-items:center;gap:6px} .text_pole{max-width:100%;box-sizing:border-box}</style><div id="extensionsMenu"></div><div id="extensions_settings"></div><div id="chat"></div><link rel="stylesheet" href="'+prefix+'sloth.css"><script type="module" src="/fixture.js"></script>';
const fixture = "(" + (async function fixtureMain(){
 const report={stages:[],errors:[],warnings:[],settingsWrites:0,metadataWrites:0};
 const pause=ms=>new Promise(r=>setTimeout(r,ms));let initialized=false;
 const snap=async name=>{const r=await fetch('/snapshot',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name})});if(!r.ok)throw Error('snapshot failed');};
 const log=console.log.bind(console);console.log=(...args)=>{if(args.some(x=>String(x).includes('Initialized.')))initialized=true;log(...args)};
 window.addEventListener('error',e=>report.errors.push(String(e.error?.stack||e.message)));
 window.addEventListener('unhandledrejection',e=>report.errors.push(String(e.reason?.stack||e.reason)));
 window.toastr=Object.fromEntries(['warning','error','success','info','clear','remove'].map(name=>[name,(...args)=>{if(name==='error'||name==='warning')report.warnings.push(name+': '+String(args[0]));}]));
 const listeners=new Map();
 const event_types=Object.fromEntries(['CHAT_CHANGED','CHARACTER_SELECTED','APP_READY','MESSAGE_RECEIVED','MESSAGE_SENT','MESSAGE_DELETED','MESSAGE_EDITED','MESSAGE_UPDATED','MESSAGE_SWIPED','USER_MESSAGE_RENDERED','CHARACTER_MESSAGE_RENDERED','MORE_MESSAGES_LOADED','WORLDINFO_UPDATED','WORLDINFO_SETTINGS_UPDATED','WORLDINFO_FORCE_ACTIVATE','WORLDINFO_SCAN_DONE','PRESET_CHANGED','MAIN_API_CHANGED','OAI_PRESET_CHANGED'].map(x=>[x,x.toLowerCase()]));
 const ctx={extensionSettings:{},event_types,eventSource:{on(type,fn){if(!listeners.has(type))listeners.set(type,new Set());listeners.get(type).add(fn)},removeListener(type,fn){listeners.get(type)?.delete(fn)},async emit(type,...args){for(const fn of listeners.get(type)||[])await fn(...args)}},characterId:0,characters:[{name:'Fixture',avatar:'fixture.png',data:{alternate_greetings:[]}}],name1:'Avatar',name2:'Fixture',chatId:'initial',chat:[],chatMetadata:{},getCurrentChatId(){return this.chatId},getRequestHeaders(){return {'Content-Type':'application/json'}},saveSettingsDebounced(){report.settingsWrites++},saveMetadata(){report.metadataWrites++},renderExtensionTemplateAsync:async(p,n)=>{const res=await fetch('/scripts/extensions/'+p+'/'+n+'.html');return res.ok?res.text():''},substituteParams:s=>s};
 window.SillyTavern={getContext:()=>ctx};
 const check=(cond,msg)=>{if(!cond)throw Error(msg)};
 async function until(fn,msg){for(let i=0;i<150;i++){if(fn())return;await pause(40)}throw Error('Timeout: '+msg)}
 const stage=async(name)=>{report.stages.push({name,settingsWrites:report.settingsWrites,metadataWrites:report.metadataWrites,storage:await (await fetch('/counts')).json(),depth:ctx.extensionSettings.sloth_copilot?.contextDepth,settingsBytes:JSON.stringify(ctx.extensionSettings.sloth_copilot||{}).length});};
 const emit=async name=>ctx.eventSource.emit(event_types[name]||name);
 async function switchChat(id,meta={}){ctx.chatId=id;ctx.chat=[];ctx.chatMetadata=meta;await emit('CHARACTER_SELECTED');await emit('CHAT_CHANGED');}
 try{
 localStorage.setItem('language','ko-kr');
 const app=await import('/scripts/extensions/third-party/sloth-copilot/index.js');
 await until(()=>initialized,'extension initialization');await pause(250);
 const s=ctx.extensionSettings.sloth_copilot;
 const wandEntries=[...document.querySelectorAll('#extensionsMenu > .list-group-item')];
 check(wandEntries.length===1&&wandEntries[0].id==='slcp-wand-btn'&&wandEntries[0].textContent.trim()==='ST Copilot (Sloth)','duplicate or non-native Copilot wand menu entry');
 check(wandEntries[0].querySelector('.fa-robot.extensionsMenuExtensionButton')&&!wandEntries[0].matches('button'),'wand entry should use native menu markup');
 check(!document.getElementById('slcp-palette-global'),'duplicate search command in host menu');
 check([...document.querySelectorAll('#slcp-menu-panel .slcp-menu-label')].some(n=>n.textContent.trim()==='검색 및 명령'),'internal search command lost');

 check(document.getElementById('slcp-window').style.display==='none','initial window not closed');
 check(!s.defaultPromptVersions,'prompt copies present');
 check(Object.keys(s.savedThemes).length===0,'default theme duplicated');
 check(report.settingsWrites===0,'startup settings writes: '+report.settingsWrites);
 await stage('startup');
 for(let i=0;i<40;i++){await switchChat('closed-'+i);ctx.chat.push({mes:'A normal RP message',name:'Fixture',send_date:String(i)});await emit('MESSAGE_RECEIVED');await emit('CHARACTER_MESSAGE_RENDERED');}
 await pause(900);await stage('40 closed chat switches');
 check(report.settingsWrites===0&&report.metadataWrites===0,'closed navigation wrote host data');
 check(report.stages.at(-1).storage.verify===0&&report.stages.at(-1).storage.read===0,'closed navigation touched files');
 document.getElementById('slcp-wand-btn').click();await app.ensureCopilotChat();await pause(450);
 check(document.getElementById('slcp-window').style.display==='flex','window failed to open');
 const native=document.querySelector('.sloth-copilot-settings');
 check(native.querySelector(':scope > .inline-drawer > .inline-drawer-header b').textContent==='ST Copilot (Sloth)','native name translated');
 check(document.querySelector('#slcp-window .slcp-title').title==='Copilot','window branding translated');
 check(native.querySelectorAll('input,select,textarea,button').length===3,'extension settings duplicate editor remains');
 const nativeContent=native.querySelector('.inline-drawer-content'); nativeContent.style.display='block';
 const nativeButtons=[...native.querySelectorAll('.slcp-native-launch > button')];
 const nb=nativeButtons.map(b=>b.getBoundingClientRect());
 check(nativeButtons.length===2&&nativeButtons.every(button=>getComputedStyle(button).flexDirection==='row'&&button.scrollWidth<=button.clientWidth+2),'native launch text overflow');
 check(Math.abs(nb[0].top-nb[1].top)<2&&nb[1].left>=nb[0].right-1,'native buttons stacked or overlapping');
 nativeContent.style.display='none';
 const menuTrigger=document.getElementById('slcp-menu-trigger'),menu=document.getElementById('slcp-menu-panel');
 menuTrigger.click();await pause(120);
 const items=[...menu.querySelectorAll('.slcp-menu-item')];
 check(menu.classList.contains('open')&&items.length===11,'menu not open or missing feature');
 check(items.every(item=>item.querySelector('.slcp-menu-label')?.textContent.trim()&&item.querySelector('.slcp-menu-description')?.textContent.trim()),'menu feature lacks explanation');
 check(items.some(item=>item.querySelector('.slcp-menu-label').textContent==='로어북 관계도'),'Korean menu labels missing');
 const mr=menu.getBoundingClientRect();
 check(mr.width>0&&mr.left>=-1&&mr.right<=innerWidth+1,'menu exceeds viewport: '+JSON.stringify({left:mr.left,right:mr.right,width:innerWidth}));
 const buttons=['slcp-inspect-btn','slcp-regen-btn','slcp-qp-toggle-btn'].map(id=>document.getElementById(id));
 const direct=document.querySelector('#slcp-window .slcp-direct-actions');
 check(buttons.every(button=>direct.contains(button)&&button.getClientRects().length&&button.querySelector('span').textContent.trim()&&button.scrollWidth<=button.clientWidth+2),'direct action missing or clipped');
 check(direct.querySelectorAll('button').length===3&&menu.contains(document.getElementById('slcp-fav-btn')),'direct actions duplicated');
 check(buttons.every(b=>document.querySelectorAll('#'+b.id).length===1),'duplicate action id');
 check(getComputedStyle(document.querySelector('#slcp-window .slcp-toolbar')).flexWrap==='nowrap','toolbar unexpectedly wrapped');
 report.menu={features:items.length,width:Math.round(mr.width),nativeQuickLaunch:true,descriptions:true};
 menuTrigger.click();

 check(document.getElementById('slcp-sess-name').textContent==='No Sessions'||document.getElementById('slcp-sess-name').textContent==='대화방 없음','empty session display: '+document.getElementById('slcp-sess-name').textContent);
 for(let i=0;i<40;i++){ctx.chat.push({mes:'RP '+i,name:'Fixture',send_date:String(i)});await emit('MESSAGE_RECEIVED');}
 await pause(1000);await stage('open empty + 40 messages');
 check(s.contextDepth===15,'context depth grew');check(!ctx.chatMetadata.sloth_copilot,'empty view wrote metadata');
 for(let i=0;i<12;i++){await switchChat('open-'+i);await app.ensureCopilotChat();}
 await pause(1100);await stage('12 open chat switches');
 check(report.settingsWrites===0&&report.metadataWrites===0,'open navigation wrote host data');check(report.stages.at(-1).storage.upload===0,'empty navigation uploaded file');
 document.getElementById('slcp-ext-settings-btn').click();await until(()=>document.getElementById('slcp-settings-overlay').style.display==='flex','settings open');await pause(300);
 const pane=document.getElementById('slcp-sp-pane-global'),overlay=document.getElementById('slcp-settings-overlay');
 const common=document.getElementById('slcp-sp-enabled').closest('.slcp-sp-group');
 const connection=document.getElementById('slcp-sp-conn-source').closest('.slcp-sp-group');
 const persona=document.getElementById('slcp-sloth-persona-settings');
 const mainGroups=[...pane.querySelectorAll(':scope > .slcp-sp-group')];
 check(mainGroups[0]===common&&mainGroups[1]===persona&&mainGroups[2]===connection,'settings priority order');
 check(document.getElementById('slcp-sp-pane-appearance').contains(document.getElementById('slcp-sp-opacity-slider'))&&!pane.contains(document.getElementById('slcp-sp-opacity-slider')),'appearance setting not separated');
 check(document.getElementById('slcp-sp-pane-about').contains(document.getElementById('slcp-sp-clear-sessions'))&&!pane.contains(document.getElementById('slcp-sp-clear-sessions')),'data management not separated');
 check(common.querySelector('.slcp-fold-toggle').getAttribute('aria-expanded')==='true','common settings collapsed');
 check(connection.classList.contains('slcp-folded'),'API details crowding initial view');
 check(!persona.classList.contains('slcp-folded'),'persona not immediately available');
 check(!persona.querySelector('[data-slcp-persona-editor]').open&&!persona.querySelector('[data-slcp-persona-profile]').open,'persona editor opened by default');
 const initialOptions=[...persona.querySelector('[data-slcp-persona-presets]').options];
 check(initialOptions.length===3&&initialOptions.every(o=>o.textContent.startsWith(['🦥','🧝','😈'][initialOptions.indexOf(o)])),'persona emoji labels or spurious empty preset');
 check(initialOptions.every(o=>o.value.startsWith('builtin:')),'persona identity changed');
 persona.scrollIntoView({block:'start'});await document.fonts.ready;await pause(100);await snap('native-persona');

 const advanced=document.getElementById('slcp-sp-lb-manage-prompt').closest('.slcp-sp-group');
 const fold=advanced.querySelector('.slcp-fold-toggle');
 check(fold.getAttribute('aria-expanded')==='false','advanced prompt group open by default');
 check(!document.getElementById('slcp-sp-lb-manage-prompt').getClientRects().length,'collapsed prompt is visible');
 fold.click();
 const advancedDetails=document.getElementById('slcp-sp-lb-manage-prompt').closest('details');
 check(fold.getAttribute('aria-expanded')==='true'&&!advancedDetails.open&&!document.getElementById('slcp-sp-lb-manage-prompt').getClientRects().length,'raw prompt exposed without explicit action');
 advancedDetails.querySelector('summary').click();
 check(document.getElementById('slcp-sp-lb-manage-prompt').getClientRects().length>0,'cannot expand advanced prompt');
 const promptButtons=[...advanced.querySelectorAll('.slcp-prompt-actions > button')];
 check(promptButtons.length>=2&&promptButtons.every(b=>b.scrollWidth<=b.clientWidth+2&&getComputedStyle(b).whiteSpace==='nowrap'),'prompt action label wraps or overflows');

 advancedDetails.open=false;
 fold.click();
 const search=document.getElementById('slcp-sp-search');
 search.value='로어북 수정';search.dispatchEvent(new Event('input',{bubbles:true}));await pause(250);
 check(overlay.classList.contains('slcp-sp-searching')&&document.getElementById('slcp-sp-lb-manage-prompt').getClientRects().length>0,'settings search did not reveal collapsed prompt');
 search.value='';search.dispatchEvent(new Event('input',{bubbles:true}));await pause(100);
 check(!overlay.classList.contains('slcp-sp-searching')&&fold.getAttribute('aria-expanded')==='false'&&!document.getElementById('slcp-sp-lb-manage-prompt').getClientRects().length,'search did not restore fold');
 const storageGroup=document.getElementById('slcp-sp-clear-sessions').closest('.slcp-sp-group');
 check(storageGroup!==common&&storageGroup.querySelector('[data-slcp-storage-controls] .slcp-sloth-storage'),'storage not separated');
 const themeRoot=document.getElementById('slcp-sp-theme-section');
 check(themeRoot.querySelector('.slcp-native-theme-note')&&!themeRoot.querySelector('select'),'native theme shows custom preset');
 const themeGroup=themeRoot.closest('.slcp-sp-group');
 overlay.querySelector('[data-sptab="appearance"]').click();await pause(80);
 if(themeGroup.classList.contains('slcp-folded'))themeGroup.querySelector('.slcp-fold-toggle').click();
 check(themeRoot.getClientRects().length>0,'theme note unavailable');
 const cv=document.createElement('canvas');cv.width=cv.height=1;const cx=cv.getContext('2d',{willReadFrequently:true});
 function rgb(v){cx.clearRect(0,0,1,1);cx.fillStyle=v;cx.fillRect(0,0,1,1);return Array.from(cx.getImageData(0,0,1,1).data).slice(0,3)}
 function luminance(v){return v.map(x=>x/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((sum,x,i)=>sum+x*[.2126,.7152,.0722][i],0)}
 function contrast(el,bg){const a=luminance(rgb(getComputedStyle(el).color)),b=luminance(rgb(getComputedStyle(bg).backgroundColor));return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)}
 const panelForContrast=overlay.querySelector('.slcp-settings-panel');
 const tab=overlay.querySelector('[data-sptab="appearance"]');
 const light={tab:contrast(tab,tab),note:contrast(themeRoot.querySelector('p'),themeGroup)};
 const getBg=el=>getComputedStyle(el).backgroundColor;
 check(getBg(panelForContrast)!==getBg(themeGroup),'native theme has no surface hierarchy');
 check(getBg(themeGroup)!==getBg(themeGroup.querySelector('.slcp-sp-group-title')),'native callout header indistinguishable');

 check(light.tab>=4.5&&light.note>=4.5,'light theme contrast: '+JSON.stringify(light));
 document.documentElement.style.setProperty('--SmartThemeBlurTintColor','#1e2025');
 document.documentElement.style.setProperty('--SmartThemeBodyColor','#e1e3e7');
 const dark={tab:contrast(tab,tab),note:contrast(themeRoot.querySelector('p'),themeGroup)};
 check(dark.tab>=4.5&&dark.note>=4.5,'dark theme contrast: '+JSON.stringify(dark));
 document.documentElement.style.removeProperty('--SmartThemeBlurTintColor');
 document.documentElement.style.removeProperty('--SmartThemeBodyColor');
 themeGroup.querySelector('.slcp-fold-toggle').click();
 // Check dynamic UI, not just CSS classes. No additional requests or saves on viewing.
 overlay.querySelector('[data-sptab="stats"]').click();
 await until(()=>overlay.querySelector('.slcp-stats-card'),'usage view');
 check(overlay.querySelectorAll('.slcp-stats-card').length===8,'usage metrics missing');
 check(overlay.querySelector('.slcp-usage-empty')&&!overlay.querySelector('.slcp-usage-svg'),'zero usage drew a chart');
 check(overlay.querySelector('.slcp-usage-intro').textContent.includes('Copilot'),'usage scope missing');
 overlay.querySelector('[data-sptab="about"]').click();
 check(overlay.querySelector('.slcp-about-simple')&&!overlay.querySelector('.slcp-about-stage,.slcp-supporters'),'old about artwork or leaderboard remains');
 check(overlay.querySelector('#slcp-about-version').textContent.includes('ambasa.15'),'about version incorrect');
 overlay.querySelector('[data-sptab="global"]').click();
 report.themeContrast={light,dark};
 const panel=overlay.querySelector('.slcp-settings-panel'),rect=panel.getBoundingClientRect();
 check(rect.width<=innerWidth+1&&rect.left>=-1&&rect.right<=innerWidth+1,'settings panel exceeds viewport');
 report.layout={viewport:innerWidth,panelWidth:Math.round(rect.width),openGroups:[...pane.querySelectorAll(':scope > .slcp-sp-group')].filter(g=>!g.classList.contains('slcp-folded')).length,collapsedSearch:true,dataSeparated:true};
 await stage('settings layout and search');
 document.getElementById('slcp-sp-close').click();await pause(150);
 document.getElementById('slcp-min-btn').click();document.getElementById('slcp-wand-btn').click();await app.ensureCopilotChat();
 document.getElementById('slcp-close-btn').click();document.getElementById('slcp-wand-btn').click();await app.ensureCopilotChat();await pause(400);await stage('settings + minimize + hide/reopen');
 check(report.settingsWrites===0&&report.metadataWrites===0,'UI actions wrote host data');check(report.stages.at(-1).storage.upload===0,'UI actions uploaded a file');
 await switchChat('child',{sloth_copilot:{format:'v4',file_id:'sloth_copilot_sess_1000000000000_parent.json',chat_id:'parent'}});await app.ensureCopilotChat();await pause(300);await stage('inherited branch');
 check(ctx.chatMetadata.sloth_copilot.chat_id==='parent','parent link overwritten');check(report.stages.at(-1).storage.upload===0,'branch copied automatically');
 await switchChat('missing',{sloth_copilot:{format:'v4',file_id:'sloth_copilot_sess_1000000000001_missing.json',chat_id:'missing'}});await app.ensureCopilotChat();await pause(300);await stage('missing linked file');
 check(ctx.chatMetadata.sloth_copilot.file_id.endsWith('missing.json'),'missing link detached');check(report.settingsWrites===0&&report.metadataWrites===0,'passive navigation wrote host data');check(report.stages.at(-1).storage.upload===0&&report.stages.at(-1).storage.delete===0,'passive navigation modified files');
 const failureCard=document.querySelector('#slcp-messages .slcp-session-load-state');
 check(failureCard&&failureCard.textContent.includes('연결된 Copilot 대화 파일이 없습니다.'),'missing file has no specific Korean status');
 check(document.getElementById('slcp-send-btn').disabled&&document.getElementById('slcp-regen-btn').disabled,'missing session accepts writes');
 check(failureCard.querySelectorAll('button').length===3,'missing session recovery controls absent');
 await snap('missing-conversation');
 const beforeRecovery=await (await fetch('/counts')).json();
 failureCard.querySelector('button').click();
 await until(()=>!failureCard.querySelector('button').disabled,'missing file retry complete');
 check(ctx.chatMetadata.sloth_copilot.file_id.endsWith('missing.json'),'failed retry detached link');
 check((await (await fetch('/counts')).json()).upload===beforeRecovery.upload,'failed retry wrote file');
 await fetch('/restore-test-session',{method:'POST'});
 failureCard.querySelector('button').click();
 await until(()=>document.getElementById('slcp-messages').textContent.includes('Recovered original conversation'),'restored session retry');
 check(!document.getElementById('slcp-send-btn').disabled,'send disabled after recovery');
 check(ctx.chatMetadata.sloth_copilot.file_id.endsWith('missing.json'),'successful retry changed link');
 const afterRecovery=await (await fetch('/counts')).json();
 check(afterRecovery.upload===beforeRecovery.upload&&afterRecovery.delete===beforeRecovery.delete&&report.metadataWrites===0&&report.settingsWrites===0,'recovery modified files or metadata');
 report.recovery={missingDetected:true,retryRestored:true,linkPreserved:true,writes:0};
 const baseline=await (await fetch('/counts')).json();
 const missingParent='sloth_copilot_sess_1000000000002_absent_parent.json';
 await switchChat('imported-first-use',{sloth_copilot:{format:'v4',file_id:missingParent,chat_id:'original'}});
 await app.ensureCopilotChat();await pause(160);
 check(!document.getElementById('slcp-send-btn').disabled&&document.querySelector('#slcp-messages .slcp-empty-state'),'imported first use is blocked');
 check(ctx.chatMetadata.sloth_copilot.file_id===missingParent,'passive imported open rewrote pointer');
 await switchChat('proxy-first-use');await app.ensureCopilotChat();await pause(160);
 check(!document.getElementById('slcp-send-btn').disabled&&document.querySelector('#slcp-messages .slcp-empty-state'),'unavailable guessed legacy GET blocks first use despite verify=false');
 const afterFirst=await (await fetch('/counts')).json();
 check(afterFirst.upload===baseline.upload&&afterFirst.delete===baseline.delete&&report.metadataWrites===0,'first use modified storage');
 await switchChat('proxy-linked',{sloth_copilot:{format:'v4',file_id:'sloth_copilot_sess_proxy_linked.json',chat_id:'proxy-linked'}});
 await app.ensureCopilotChat();await pause(100);
 check(document.getElementById('slcp-send-btn').disabled&&ctx.chatMetadata.sloth_copilot.file_id==='sloth_copilot_sess_proxy_linked.json','existing linked unreadable history not protected');
 check(![...document.querySelectorAll('#slcp-messages .slcp-session-load-state button')].some(b=>b.textContent==='새 Copilot 대화 시작'),'existing linked unreadable file offered unsafe shortcut');
 report.firstUse={importedAbsentParent:true,unavailableLegacyProbe:true,existingUnreadableProtected:true,passiveWrites:0};
 await switchChat('intentional'); await app.ensureCopilotChat();
 document.getElementById('slcp-new-sess-btn').click();
 await until(()=>document.querySelector('.slcp-dialog-overlay .slcp-dialog-ok'),'new session dialog');
 const newDialog=document.querySelector('.slcp-dialog-overlay');
 check(newDialog.querySelector('.slcp-dialog-title').textContent==='새 대화방'&&newDialog.querySelector('.slcp-dialog-ok').textContent==='만들기'&&newDialog.querySelector('.slcp-dialog-cancel').textContent==='취소','new session dialog contains English UI');
 const tempSwitch=newDialog.querySelector('#slcp-sess-tmp-toggle');
 check(tempSwitch.getAttribute('aria-checked')==='false','temporary switch state missing');
 tempSwitch.click();check(tempSwitch.getAttribute('aria-checked')==='true','temporary switch state not updated');tempSwitch.click();
 await until(()=>newDialog.classList.contains('visible'),'new session dialog visible');
 const nameInput=newDialog.querySelector('.slcp-dialog-input');
 const composingName=new KeyboardEvent('keydown',{key:'Enter',isComposing:true,bubbles:true,cancelable:true});
 nameInput.dispatchEvent(composingName);await pause(180);
 check(!composingName.defaultPrevented&&newDialog.isConnected&&newDialog.classList.contains('visible'),'IME confirmed session dialog');
 document.querySelector('.slcp-dialog-overlay .slcp-dialog-input').value='Intentional session';
 document.querySelector('.slcp-dialog-overlay .slcp-dialog-ok').click();
 await until(()=>ctx.chatMetadata.sloth_copilot?.file_id,'explicit session linked');
 await pause(1400);
 const id=ctx.chatMetadata.sloth_copilot.file_id;
 const stored=await (await fetch('/user/files/'+id)).json();
 check(stored.bucket?.sessions?.length===1 && stored.bucket.sessions[0].name==='Intentional session','explicit session content not saved');
 await stage('explicit session creation');
 check(report.stages.at(-1).storage.upload===2,'expected exactly one session and one statistics file');
 check(report.stages.at(-1).storage.delete===0,'unexpected deletion');
 check(report.settingsWrites<=1,'unexpected host settings writes after explicit action');
 await pause(200);
 document.getElementById('slcp-ext-settings-btn').click();
 await until(()=>document.getElementById('slcp-settings-overlay').style.display==='flex','persona settings open');
 const root=document.getElementById('slcp-sloth-persona-settings');
 const picker=root.querySelector('[data-slcp-persona-presets]');
 const field=name=>root.querySelector('[data-slcp-persona-field="'+name+'"]');
 const action=name=>root.querySelector('[data-slcp-persona-action="'+name+'"]');
 const choose=id=>{picker.value=id;picker.dispatchEvent(new Event('change',{bubbles:true}));};
 check(Array.from(picker.options).filter(o=>o.value.startsWith('builtin:')).length===3,'three builtin personalities missing');
 const before=report.settingsWrites;
 choose('builtin:ddini');await pause(100);
 check(s.slothPersona.presetId==='builtin:ddini'&&!s.slothPersona.personality,'built-in prompt copied into settings');
 check(field('name').value==='Ddini'&&field('personality').value.includes('(◕‿◕✿)'),'Ddini definition not loaded');
 check(action('delete').disabled,'builtin can be deleted');
 root.querySelector('[data-slcp-persona-profile] > summary').click();
 check(field('humanName').getClientRects().length>0,'Human profile editor not visible');
 field('humanName').value='Actual Human';field('humanInfo').value='Not my RP persona';action('apply-profile').click();await pause(80);
 choose('builtin:tifo');await pause(100);
 check(field('humanName').value==='Actual Human'&&field('humanInfo').value==='Not my RP persona','Human identity changed on preset switch');
 root.querySelector('[data-slcp-persona-editor] > summary').click();
 check(field('name').getClientRects().length>0,'personality editor not visible');
 field('name').value='My Helper';field('personality').value='My custom voice';action('save').click();
 await until(()=>document.querySelector('.slcp-dialog-overlay .slcp-dialog-input'),'custom preset save dialog');
 document.querySelector('.slcp-dialog-overlay .slcp-dialog-input').value='My custom preset';
 document.querySelector('.slcp-dialog-overlay .slcp-dialog-ok').click();await pause(200);
 check(s.slothPersonaPresets.length===1&&s.slothPersonaPresets[0].persona.personality==='My custom voice','custom preset not saved');
 check(!s.slothPersona.personality&&s.slothPersona.presetId===s.slothPersonaPresets[0].id,'custom prompt duplicated');
 choose('builtin:ddini');await pause(150);
 check(s.slothPersona.humanName==='Actual Human','actual user profile not preserved');
 check(report.settingsWrites-before===5,'unexpected number of explicit personality settings writes: '+(report.settingsWrites-before));
 document.getElementById('slcp-sp-close').click();
 await stage('personality preset UI');
 check(report.stages.at(-1).storage.upload===2,'personality switch generated files');
 Object.assign(s,{connectionSource:'custom',customUrl:location.origin+'/mock/v1',customModel:'fixture',forceStreaming:'off',toolsEnabled:true,toolsMaxRounds:3,toolsEnabled_get_extension_settings:false,toolsEnabled_get_extension_readme:false,includeSystemPrompt:false,includeCharacterCard:false,includeUserPersonality:false,includeAuthorsNote:false,lorebookEnabled:false,lorebookAIManageEnabled:false,includeSummaryception:false,memoryEnabled:false,nativePromptProposals:false,contextDepth:0,applyRegexToContext:false,charEditAIEnabled:false,chatEditAIEnabled:false});
 ctx.getTokenCount=()=>100;
 ctx.chat=[{mes:'Hello from the RP',name:'Fixture',is_user:false,send_date:'now'}];
 document.getElementById('slcp-input').value='Test repeated tool calls';
 document.getElementById('slcp-send-btn').click();
 await until(()=>document.getElementById('slcp-messages')?.textContent.includes('Mock final answer'),'bounded tool reply');
 await pause(1700);await stage('duplicate tool rounds');
 const result=await (await fetch('/counts')).json();
 check(result.models===3,'expected three model calls, got '+result.models);
 check(result.finalTools===false,'tools still offered on final round');
 check(result.toolResults[1].includes('Identical lookup already attempted'),'repeat not blocked');
 const savedReply=(await (await fetch('/user/files/'+id)).json()).bucket.sessions[0].messages.filter(m=>m.role==='assistant').at(-1);
 check(savedReply.toolCalls.filter(x=>x.status==='done').length===2,'duplicate tools were executed or unique calls missing');
 check(savedReply.toolCalls.filter(x=>x.status==='warning').length>=2,'repeated and final tools were not marked skipped');
 check(result.toolResults[0].includes('tool_calls_system'),'initial tools missing');
 document.getElementById('slcp-input').value='Simple chat';
 document.getElementById('slcp-send-btn').click();
 await until(()=>document.getElementById('slcp-messages')?.textContent.includes('Mock conversational answer'),'plain answer');
 await pause(1300);await stage('plain conversation');
 check((await (await fetch('/counts')).json()).models===4,'plain conversation made an extra model call');

 document.getElementById('slcp-ext-settings-btn').click();
 await until(()=>document.getElementById('slcp-settings-overlay').style.display==='flex','theme settings reopen');
 overlay.querySelector('[data-sptab="appearance"]').click();await pause(80);
 const themeSwitch=document.querySelector('[data-slcp-sloth-setting="slothThemeSync"]');
 const oldCustom=JSON.stringify(s.customTheme);
 const writesBeforeTheme=report.settingsWrites;
 themeSwitch.checked=false;themeSwitch.dispatchEvent(new Event('change',{bubbles:true}));await pause(120);
 check(!document.body.classList.contains('slcp-sloth-theme')&&themeRoot.querySelector('#slcp-theme-profile-select'),'custom theme editor unavailable');
 const liveWin=document.getElementById('slcp-window'), settingsPanel=overlay.querySelector('.slcp-settings-panel');
 const expectedDefault=rgb(s.customTheme.bg);
 const colorClose=(a,b)=>a.every((n,i)=>Math.abs(n-b[i])<3);
 check(colorClose(rgb(getBg(settingsPanel)),expectedDefault),'custom settings panel is not selected background: '+getBg(settingsPanel));
 check(colorClose(rgb(getBg(liveWin)),expectedDefault),'custom chat window is not selected background: '+getBg(liveWin));
 check(contrast(themeRoot.querySelector('[data-key="text"]'),themeRoot.querySelector('[data-key="text"]'))>=4.5,'custom theme editor field contrast');
 check(themeRoot.querySelectorAll('.slcp-theme-var-input').length===20,'theme controls lost');
 check([...themeRoot.querySelectorAll('.slcp-theme-var-label')].every(n=>/[가-힣]/.test(n.textContent)),'untranslated theme labels');
 const themeSelector=()=>themeRoot.querySelector('#slcp-theme-profile-select');
 check(themeSelector().value==='__preset__default','default preset identity incorrect');
 const actualThemeGroup=themeRoot.closest('.slcp-sp-group');
 if(actualThemeGroup.classList.contains('slcp-folded'))actualThemeGroup.querySelector('.slcp-fold-toggle').click();
 actualThemeGroup.scrollIntoView({block:'start'});await pause(120);
 check([...themeRoot.querySelectorAll('.slcp-profile-icon-btn')].every(b=>b.getBoundingClientRect().width>=24&&b.getBoundingClientRect().height>=24),'theme action hit area too small');
 await snap('dark-sky-settings');
 const panelBefore=getBg(settingsPanel),hostBefore=getComputedStyle(native.querySelector('.inline-drawer-header')).color;
 // Use the actual preset selector, not an artificial assignment to CSS.
 themeSelector().value='__preset__forest_gold';themeSelector().dispatchEvent(new Event('change',{bubbles:true}));await pause(120);
 check(s.customTheme.label==='Forest & Gold'&&themeSelector().value==='__preset__forest_gold','preset selection failed');
 check(getBg(settingsPanel)!==panelBefore&&colorClose(rgb(getBg(settingsPanel)),rgb(s.customTheme.bg)),'preset not applied to settings');
 check(colorClose(rgb(getBg(liveWin)),rgb(s.customTheme.bg)),'preset not applied to main window');
 check(getComputedStyle(native.querySelector('.inline-drawer-header')).color===hostBefore,'host menu was recolored');
 const bgField=themeRoot.querySelector('[data-key="bg"]');
 bgField.value='#203b2f';bgField.dispatchEvent(new Event('change',{bubbles:true}));await pause(80);
 check(s.customTheme.bg==='#203b2f'&&colorClose(rgb(getBg(settingsPanel)),[32,59,47])&&colorClose(rgb(getBg(liveWin)),[32,59,47]),'live edit is not shared across windows');
 check(themeSelector().selectedOptions[0].textContent.includes('수정됨'),'edited preset not identified');
 const invalidBefore=report.settingsWrites;
 bgField.value='not-a-color';bgField.dispatchEvent(new Event('change',{bubbles:true}));
 check(bgField.getAttribute('aria-invalid')==='true'&&s.customTheme.bg==='#203b2f'&&report.settingsWrites===invalidBefore,'invalid color corrupted settings');
 bgField.value='#203b2f';
 // Opening an existing color picker and a newly mounted custom dialog must use the same palette.
 themeRoot.querySelector('[data-key="bg"]').closest('.slcp-theme-var-wrap').querySelector('.slcp-theme-var-preview').click();await pause(80);
 const colorPop=document.querySelector('.slcp-color-pop');
 check(colorPop&&colorClose(rgb(getBg(colorPop)),[32,59,47]),'new color picker not using current palette');
 colorPop.querySelector('.slcp-action-btn').click();
 themeRoot.querySelector('#slcp-theme-save').click();
 await until(()=>document.querySelector('.slcp-dialog-overlay .slcp-dialog-box'),'save theme dialog');
 check(colorClose(rgb(getBg(document.querySelector('.slcp-dialog-overlay .slcp-dialog-box'))),[32,59,47]),'new dialog not using current palette');
 document.querySelector('.slcp-dialog-overlay .slcp-dialog-cancel').click();await pause(180);
 // Rebuild editor and confirm a modified built-in does not claim to be Dark Sky.
 document.getElementById('slcp-sp-close').click();await pause(80);
 document.getElementById('slcp-ext-settings-btn').click();await until(()=>overlay.style.display==='flex','reopen edited theme');
 overlay.querySelector('[data-sptab="appearance"]').click();await pause(100);
 check(themeSelector().value==='__current__','modified theme falsely labeled as built-in on reopen');
 themeRoot.closest('.slcp-sp-group').scrollIntoView({block:'start'});await snap('custom-theme-settings');
 const oldThemeAfterEdit=JSON.stringify(s.customTheme);
 const writesAfterEdit=report.settingsWrites;

 themeSwitch.checked=true;themeSwitch.dispatchEvent(new Event('change',{bubbles:true}));await pause(120);
 check(document.body.classList.contains('slcp-sloth-theme')&&!themeRoot.querySelector('select')&&JSON.stringify(s.customTheme)===oldThemeAfterEdit,'theme toggle replaced stored custom theme');
 check(report.settingsWrites-writesAfterEdit===1,'theme toggle generated extra writes');
 check(colorClose(rgb(getBg(settingsPanel)),[245,245,239]),'native theme did not restore');
 check(report.settingsWrites-writesBeforeTheme===4,'theme operations generated extra writes');
 report.sharedPalette={settings:true,main:true,newDialog:true,colorPicker:true,customEdit:true,invalidRejected:true,nativeRestored:true};

 report.themeSwitch=true;

 report.fullUI={tabs:{},menus:{},issues:[]};
 const selectTab=id=>overlay.querySelector('[data-sptab="'+id+'"]').click();
 selectTab('memory');await pause(100);
 const mem=document.getElementById('slcp-sp-memory-enabled'),memInitial=mem.checked;
 selectTab('tools');await pause(100);selectTab('memory');await pause(100);
 check(mem===document.getElementById('slcp-sp-memory-enabled'),'memory controls replaced on reopen');
 let writes=report.settingsWrites;
 const memoryDep=document.getElementById('slcp-memory-dependent'),memoryNotice=document.getElementById('slcp-memory-paused');
 const subordinate=[s.memoryInject,s.requireMemoryApproval,s.memoryNotify];
 mem.click();await pause(30);check(s.memoryEnabled!==memInitial&&report.settingsWrites-writes===1,'memory toggle not single-write');
 check(memoryDep.disabled===!s.memoryEnabled&&memoryNotice.hidden===s.memoryEnabled&&document.getElementById('slcp-sp-memory-inject').matches(':disabled')===!s.memoryEnabled,'memory state not reflected');
 check(JSON.stringify(subordinate)===JSON.stringify([s.memoryInject,s.requireMemoryApproval,s.memoryNotify]),'memory choices were changed');
 writes=report.settingsWrites;mem.click();await pause(30);check(s.memoryEnabled===memInitial&&report.settingsWrites-writes===1&&memoryDep.disabled===!memInitial,'memory restore not single-write');
 selectTab('tools');await pause(100);
 const enabled=document.getElementById('slcp-sp-tools-enabled'),enabledInitial=enabled.checked;
 writes=report.settingsWrites;enabled.click();await pause(30);
 check(s.toolsEnabled!==enabledInitial&&report.settingsWrites-writes===1,'tools toggle not single-write');
 const toolsDep=document.getElementById('slcp-tools-dependent'),toolNotice=document.getElementById('slcp-tools-paused');
 check(toolsDep.disabled===!s.toolsEnabled&&toolNotice.hidden===s.toolsEnabled,'tool state not reflected');
 if(!s.toolsEnabled)check([...document.querySelectorAll('#slcp-sp-tools-list input[type=checkbox]')].every(n=>n.disabled),'disabled tool still editable');
 writes=report.settingsWrites;enabled.click();await pause(30);
 check(s.toolsEnabled===enabledInitial&&report.settingsWrites-writes===1&&toolsDep.disabled===!enabledInitial,'tools restore not single-write');
 const rounds=document.getElementById('slcp-sp-tools-max-rounds'),oldRounds=rounds.value;
 rounds.value='100';rounds.dispatchEvent(new Event('change',{bubbles:true}));
 check(rounds.value==='10'&&s.toolsMaxRounds===10,'round limit not normalized');
 rounds.value=oldRounds;rounds.dispatchEvent(new Event('change',{bubbles:true}));
 report.fullUI.settingsRegression={memorySingleWrite:true,toolsSingleWrite:true,roundLimit:true};

 const auditView=(node)=>{
   const visible=el=>el.getClientRects().length&&getComputedStyle(el).visibility!=='hidden';
   const bounds=node.getBoundingClientRect();
   const english=new Set(),overflows=[];
   const walker=document.createTreeWalker(node,NodeFilter.SHOW_TEXT);
   while(walker.nextNode()){
     const n=walker.currentNode,p=n.parentElement,txt=n.nodeValue.trim().replace(/\s+/g,' ');
     if(!p||!visible(p)||p.closest('pre,code,textarea,script,style,svg,.slcp-msg-content,[contenteditable]'))continue;
     if(/[A-Za-z]{3,}/.test(txt)&&!/[가-힣]/.test(txt)&&txt.length<220&&txt.length>2&&!/^(?:Copilot|Fixture|Actual Human|AGPL-3.0|QQ-Corporation \/ Supker|AmbasaS2|v\d|https?:|[0-9.,% /]+|AI|API|JSON|RP|Ctrl|Alt|Shift|sk-|RGBA|rgb|#)/.test(txt))english.add(txt);
   }
   for(const e of node.querySelectorAll('button,summary,select,input:not([type=hidden]):not([type=checkbox]):not([type=range]),.slcp-sp-label,.slcp-menu-label')){
     if(!visible(e))continue;
     const b=e.getBoundingClientRect(),style=getComputedStyle(e);
     if(b.width>0&&(e.scrollWidth>e.clientWidth+4&&e.matches('button,summary')||b.left<bounds.left-4||b.right>bounds.right+4))overflows.push({id:e.id,cls:String(e.className).slice(0,65),text:(e.textContent||e.getAttribute('aria-label')||'').trim().slice(0,65),w:Math.round(b.width),scroll:e.scrollWidth,left:Math.round(b.left),right:Math.round(b.right)});
   }
   return {english:[...english].slice(0,90),overflows:overflows.slice(0,45),width:Math.round(bounds.width),height:Math.round(bounds.height),controls:[...node.querySelectorAll('button,input,select,textarea,summary')].filter(visible).length};
 };
 const getView=()=>overlay.querySelector('.slcp-settings-panel');
 const tabBounds=getView().querySelector('.slcp-sp-tabs').getBoundingClientRect();
 check([...getView().querySelectorAll('.slcp-sp-tab')].every(n=>{const b=n.getBoundingClientRect();return b.left>=tabBounds.left-2&&b.right<=tabBounds.right+2}),'settings tabs not all reachable');
 for(const tabButton of overlay.querySelectorAll('.slcp-sp-tab')){
    const id=tabButton.dataset.sptab;
    tabButton.click();await pause(220);
    const pane=document.getElementById('slcp-sp-pane-'+id);
    if(!pane||!pane.getClientRects().length){report.fullUI.issues.push('Tab unavailable: '+id);continue;}
    await snap('purpose-tab-'+id);
    const groups=[...pane.querySelectorAll('.slcp-sp-group.slcp-folded .slcp-fold-toggle')];
    groups.forEach(b=>b.click());
    const details=[...pane.querySelectorAll('details.slcp-sloth-detail')];details.forEach(d=>d.open=true);
    await pause(80);overlay.querySelector('.slcp-sp-body').scrollTop=0;
    report.fullUI.tabs[id]=auditView(getView());
    await snap('audit-tab-'+id);
    groups.forEach(b=>{if(b.getAttribute('aria-expanded')==='true')b.click();});
    details.forEach(d=>d.open=false);
 }
 document.getElementById('slcp-sp-close').click();await pause(120);
 const directActions=['slcp-inspect-btn','slcp-regen-btn','slcp-qp-toggle-btn'].map(id=>document.getElementById(id));
 const menuActions=[...menu.querySelectorAll('.slcp-menu-item')];
 const actionList=[...directActions,...menuActions];
 const labels=['inspect','regen','quick','characters','lorebooks','memory','prompts','graph','activation','pins','favorites','journal','search','sessions'];
 const ids=['slcp-ctx-modal',null,null,'slcp-char-overlay','slcp-lb-overlay','slcp-memory-manager','slcp-pm-modal','slcp-graph-modal','slcp-activation-modal','slcp-context-pins','slcp-fav-panel','slcp-journal-modal','slcp-command-palette','slcp-session-organizer'];
 const modelBefore=(await (await fetch('/counts')).json()).models;
 for(const [i,b] of actionList.entries()){
    const key=labels[i],entry={i,label:b.querySelector('.slcp-menu-label,span')?.textContent},before=new Set([...document.querySelectorAll('.slcp-x-overlay,.slcp-modal-overlay,.slcp-lb-overlay,.slcp-char-overlay')].filter(e=>e.getClientRects().length));
    if(menu.contains(b)&&!menu.classList.contains('open'))menuTrigger.click();
    if(menu.contains(b))check([...menu.querySelectorAll('.slcp-menu-copy')].every(n=>n.scrollWidth<=n.clientWidth+2),'menu copy clipped');
    const previousErrors=report.errors.length;
    b.click();await pause(key==='regen'?1000:300);
    check(!menu.classList.contains('open')&&getComputedStyle(menu).display==='none','menu stays open after '+key);
    let root=ids[entry.i]&&document.getElementById(ids[entry.i]);
    if(!root?.getClientRects().length)root=[...document.querySelectorAll('.slcp-x-overlay,.slcp-modal-overlay,.slcp-lb-overlay,.slcp-char-overlay')].find(e=>!before.has(e)&&e.getClientRects().length);
    if(key==='regen'||key==='quick')root=liveWin;
    if(key==='graph')check(root.querySelector('.slcp-graph-stage').hidden,'empty graph retained canvas');
    if(key==='activation')check(root.querySelector('.slcp-activation-workspace').hidden,'empty activation workspace retained');
    const actual=root?.querySelector('.slcp-x-dialog,.slcp-modal,.slcp-lb-panel,.slcp-char-panel')||root;
    report.fullUI.menus[key]={label:entry.label,opened:!!actual?.getClientRects().length,errorCount:report.errors.length-previousErrors,...(actual?.getClientRects().length?auditView(actual):{})};
    if(actual?.getClientRects().length)await snap('audit-menu-'+key);
    if(root===liveWin)continue;
    if(root?._scpClose){root._scpClose();await pause(210);}
    else if(root){
      const close=root.querySelector('[id$="-close"],[id$="-close-btn"],.slcp-modal-close,.slcp-hbtn-close');
      if(close)close.click();else root.style.display='none';
      await pause(150);
      if(root.getClientRects().length)root.style.display='none';
    }
 }
 report.fullUI.modelCalls=(await (await fetch('/counts')).json()).models-modelBefore;
 report.fullUI.issues.push(...Object.entries(report.fullUI.menus).filter(([k,v])=>!v.opened||v.errorCount).map(([k,v])=>k+': '+JSON.stringify(v)));

 check(Object.keys(report.fullUI.tabs).length===8&&Object.keys(report.fullUI.menus).length===14&&report.fullUI.issues.length===0,'UI sweep failed: '+JSON.stringify(report.fullUI.issues));
 check(report.fullUI.modelCalls===1,'unexpected model calls in menu sweep');
 check(Object.values(report.fullUI.tabs).every(v=>!v.overflows.length),'settings control overflow: '+JSON.stringify(Object.entries(report.fullUI.tabs).filter(([k,v])=>v.overflows.length).map(([k,v])=>[k,v.overflows])));
 // A normal first message, not merely an empty view, creates an independent file.
 const beforeFirstSend=(await (await fetch('/counts')).json());
 await switchChat('imported-first-use',{sloth_copilot:{format:'v4',file_id:missingParent,chat_id:'original'}});
 await app.ensureCopilotChat();await pause(160);
 check(ctx.chatMetadata.sloth_copilot.file_id===missingParent&&!document.getElementById('slcp-send-btn').disabled,'first use reentry lost readiness');
 const firstInput=document.getElementById('slcp-input');firstInput.value='First Copilot conversation';
 const imeBefore=(await (await fetch('/counts')).json()).models;
 let bubbledEnter=0;const hostEnter=e=>{if(e.key==='Enter')bubbledEnter++};document.addEventListener('keydown',hostEnter);
 firstInput.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',isComposing:true,bubbles:true,cancelable:true}));
 firstInput.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',keyCode:229,bubbles:true,cancelable:true}));
 await pause(200);document.removeEventListener('keydown',hostEnter);
 check((await (await fetch('/counts')).json()).models===imeBefore&&bubbledEnter===0&&firstInput.value==='First Copilot conversation','IME sent a message or leaked Enter to host');
 firstInput.dispatchEvent(new Event('input',{bubbles:true}));
 document.getElementById('slcp-send-btn').click();
 await until(()=>document.getElementById('slcp-messages').textContent.includes('Mock conversational answer.'),'first-use model reply');
 await until(()=>ctx.chatMetadata.sloth_copilot?.file_id!==missingParent,'first-use independent file link');
 const firstId=ctx.chatMetadata.sloth_copilot.file_id;
 await pause(1500);
 const firstFile=await (await fetch('/user/files/'+firstId)).json();
 check(firstFile.chat_id_reference==='imported-first-use'&&firstFile.bucket.sessions.some(session=>session.messages.some(m=>m.content==='First Copilot conversation')),'first message did not persist');
 check((await fetch('/user/files/'+missingParent)).status===404,'old parent was recreated');
 const afterFirstSend=await (await fetch('/counts')).json();
 check(afterFirstSend.delete===beforeFirstSend.delete,'first use deleted a file');
 report.firstUse.firstMessageSaved=true;
 // An uncertain legacy probe must not block an unlinked first-time user forever.
 await switchChat('proxy-unknown-first-use');await app.ensureCopilotChat();await pause(160);
 const unknown=document.querySelector('#slcp-messages .slcp-session-load-state');
 check(unknown&&unknown.textContent.includes('연결된 Copilot 대화가 없습니다'),'unlinked legacy probe has no clear explanation');
 const startNew=[...unknown.querySelectorAll('button')].find(b=>b.textContent==='새 Copilot 대화 시작');
 check(startNew,'unlinked unknown file has no safe start shortcut');
 const beforeUnknown=await (await fetch('/counts')).json(),metadataBeforeUnknown=report.metadataWrites;
 startNew.click();startNew.click();
 await until(()=>document.querySelector('.slcp-dialog-overlay .slcp-dialog-cancel'),'legacy start confirmation');await pause(100);
 const confirmNew=document.querySelector('.slcp-dialog-overlay');
 const cancelNew=confirmNew.querySelector('.slcp-dialog-cancel');
 check(document.querySelectorAll('.slcp-dialog-overlay').length===1&&document.activeElement===cancelNew,'duplicate dialog or unsafe default focus');
 const cancelEnter=new KeyboardEvent('keydown',{key:'Enter',bubbles:true,cancelable:true});
 cancelNew.dispatchEvent(cancelEnter);check(!cancelEnter.defaultPrevented,'Cancel Enter hijacked by confirmation');cancelNew.click();await pause(180);
 check(report.metadataWrites===metadataBeforeUnknown&&!ctx.chatMetadata.sloth_copilot,'cancel changed the chat link');
 startNew.click();await until(()=>document.querySelector('.slcp-dialog-overlay .slcp-dialog-ok'),'legacy start retry');
 document.querySelector('.slcp-dialog-overlay .slcp-dialog-ok').click();
 await until(()=>!document.getElementById('slcp-send-btn').disabled,'fresh conversation ready');
 const afterUnknown=await (await fetch('/counts')).json();
 check(afterUnknown.delete===beforeUnknown.delete&&afterUnknown.upload===beforeUnknown.upload,'starting new conversation deleted or uploaded files');
 check(ctx.chatMetadata.sloth_copilot?.format==='cleared','explicit start did not mark new conversation');
 report.firstUse.unknownLegacyExplicitStart=true;
  check(report.errors.length===0,'browser errors: '+report.errors.join(' | '));report.pass=true;
 }catch(e){report.pass=false;report.failure=e.stack||String(e)}
 await fetch('/report',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(report)});
}).toString() + ")()";
let resolveReport;const result=new Promise(resolve=>resolveReport=resolve);
const server=http.createServer(async(req,res)=>{
 const p=new URL(req.url,'http://localhost').pathname;
 const send=(v,status=200,type='application/json')=>{res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store'});res.end(typeof v==='string'?v:JSON.stringify(v))};
 const body=async()=>{let s='';for await(const c of req)s+=c;return JSON.parse(s||'{}')};
 if(p==='/')return send(html,200,'text/html');
 if(p==='/fixture.js')return send(fixture,200,'text/javascript');
 if(hostPublic&&(p==='/fixture-host.css'||p==='/fixture-mobile.css')){
  const file=path.join(hostPublic,p==='/fixture-host.css'?'style.css':'css/mobile-styles.css');
  if(fs.existsSync(file))return send(fs.readFileSync(file,'utf8'),200,'text/css');
  return send('',404,'text/css');
 }
 if(hostPublic&&/^\/(?:css|img|webfonts|fonts)\/[a-zA-Z0-9_./-]+$/.test(p)){
  const file=path.resolve(hostPublic,'.'+p),base=path.resolve(hostPublic)+path.sep;
  const ext=path.extname(file);
  const mime={'.css':'text/css','.svg':'image/svg+xml','.woff2':'font/woff2','.woff':'font/woff','.ttf':'font/ttf','.png':'image/png','.webp':'image/webp','.jpg':'image/jpeg'}[ext];
  if(file.startsWith(base)&&mime&&fs.existsSync(file)&&fs.statSync(file).isFile()){res.writeHead(200,{'Content-Type':mime});res.end(fs.readFileSync(file));return;}
  return send('',404);
 }
 if(p==='/snapshot'){
  const {name}=await body();
  if(captureDir){try{await screenshot(name);return send({ok:true});}catch(e){return send({error:String(e)},500);}}
  return send({ok:true});
 }

 if(p==='/restore-test-session'&&req.method==='POST'){
   const id='sloth_copilot_sess_1000000000001_missing.json';
   files.set(id,{_version:4,file_id:id,owner:{type:'character',id:'fixture.png'},chat_id_reference:'missing',bucket:{activeSessionId:'recovered',sessions:[{id:'recovered',name:'Recovered',created:1,messages:[{id:'recover1',role:'user',content:'Recovered original conversation',timestamp:1}]}]}});
   return send({ok:true});
 }
 if(p==='/counts')return send(counts);
 if(p==='/report'){const r=await body();send({ok:true});resolveReport(r);return}
 if(p==='/script.js')return send('export {};',200,'text/javascript');
 if(p==='/scripts/world-info.js')return send('export const selected_world_info=[]; export function getWorldInfoSettings(){return {}}',200,'text/javascript');
 if(p==='/scripts/utils.js')return send('export const noop=()=>{}',200,'text/javascript');
 if(p==='/mock/v1/chat/completions'){
   const b=await body();counts.models++;
   const sys=b.messages.find(m=>m.role==='system')?.content||'';
   if(counts.models===1) counts.toolResults.push(sys.includes('tool_calls_system')?'tool_calls_system':'missing');
   if(counts.models===3){counts.finalTools=sys.includes('<tool_calls_system>');counts.toolResults.push(b.messages.map(m=>typeof m.content==='string'?m.content:'').join('\n').includes('Identical lookup already attempted')?'Identical lookup already attempted':'missing duplicate warning');}
   const block=calls=>'\x60\x60\x60tool_call\n'+JSON.stringify(calls)+'\n\x60\x60\x60';
   const stats={name:'get_chat_stats',input:{}},recent={name:'get_recent_messages',input:{count:1}};
   const output=counts.models===1?block([stats,stats,recent]):counts.models===2?block([stats]):counts.models===3?'Mock final answer. '+block([stats]):'Mock conversational answer.';
   return send({choices:[{message:{content:output},finish_reason:'stop'}]});
 }
 if(p==='/api/files/verify'){counts.verify++;const b=await body();return send(Object.fromEntries(b.urls.filter(u=>!u.endsWith('/copilot_sess_proxy-unknown-first-use.json')).map(u=>[u,files.has(u.split('/').at(-1))])))}
 if(p==='/api/files/upload'){counts.upload++;const b=await body();files.set(b.name,JSON.parse(Buffer.from(b.data,'base64').toString()));return send({path:'/user/files/'+b.name})}
 if(p==='/api/files/delete'){counts.delete++;const b=await body();files.delete(b.path.split('/').at(-1));return send({ok:true})}
 if(p.startsWith('/user/files/')){counts.read++;const name=decodeURIComponent(p.split('/').at(-1));if(name==='copilot_sess_proxy-first-use.json'||name==='sloth_copilot_sess_proxy_linked.json'||name==='copilot_sess_proxy-unknown-first-use.json')return send('<html>Not found</html>',403,'text/html');const value=files.get(name);return send(value||{},value?200:404)}
 if(p.startsWith(prefix)){
 const file=path.resolve(root,decodeURIComponent(p.slice(prefix.length)));
 if(file.startsWith(root+path.sep)&&fs.existsSync(file)&&fs.statSync(file).isFile()){
 const ext=path.extname(file);res.writeHead(200,{'Content-Type':({'.js':'text/javascript','.html':'text/html','.css':'text/css','.json':'application/json','.png':'image/png','.jpg':'image/jpeg'})[ext]||'application/octet-stream'});res.end(fs.readFileSync(file));return}
 }
 if(p!=='/favicon.ico')counts.unexpected.push(req.method+' '+p);
 send({},404)
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const port=server.address().port;
const chrome=process.env.CHROME_PATH||'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
async function screenshot(name){
 if(!/^[a-z0-9-]+$/.test(name))throw Error('invalid screenshot name');
 const devtoolsFile=path.join(profile,'DevToolsActivePort');
 for(let i=0;i<100&&!fs.existsSync(devtoolsFile);i++)await new Promise(r=>setTimeout(r,50));
 const debugPort=fs.readFileSync(devtoolsFile,'utf8').split(/\r?\n/)[0];
 const pages=await (await fetch('http://127.0.0.1:'+debugPort+'/json/list')).json();
 const page=pages.find(p=>p.type==='page'&&p.url.includes('127.0.0.1:'+port));
 if(!page)throw Error('fixture tab not found');
 const ws=new WebSocket(page.webSocketDebuggerUrl);
 const result=await new Promise((resolve,reject)=>{
  ws.addEventListener('open',()=>ws.send(JSON.stringify({id:1,method:'Page.captureScreenshot',params:{format:'png',fromSurface:true}})));
  ws.addEventListener('message',event=>{const msg=JSON.parse(event.data);if(msg.id===1){ws.close();msg.result?resolve(msg.result):reject(Error(JSON.stringify(msg.error)));}});
  ws.addEventListener('error',()=>reject(Error('CDP connection failed')));
 });
 fs.mkdirSync(captureDir,{recursive:true});fs.writeFileSync(path.join(captureDir,name+'.png'),Buffer.from(result.data,'base64'));
}
const child=spawn(chrome,['--headless=new','--remote-debugging-port=0','--window-size='+ (process.env.SCP_TEST_VIEWPORT||'1200,900'),'--disable-gpu','--disable-extensions','--no-first-run','--disable-background-networking','--disable-default-apps','--no-default-browser-check','--user-data-dir='+profile,'http://127.0.0.1:'+port+'/'],{stdio:'ignore'});
let timeout;const r=await Promise.race([result,new Promise(resolve=>timeout=setTimeout(()=>resolve({pass:false,failure:'browser report timeout',counts}),110000))]);clearTimeout(timeout);
console.log(JSON.stringify(r,null,2));child.kill();server.close();setTimeout(()=>{try{fs.rmSync(profile,{recursive:true,force:true,maxRetries:3,retryDelay:100})}catch{}process.exit(r.pass?0:1)},500);
