import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {spawn} from 'node:child_process';
const root=process.cwd(),prefix='/scripts/extensions/third-party/sloth-copilot/';
const profile=fs.mkdtempSync(path.join(os.tmpdir(),'slcp-browser-'));
const counts={verify:0,read:0,upload:0,delete:0,unexpected:[]};
const files=new Map();
const parentId='sloth_copilot_sess_1000000000000_parent.json';
files.set(parentId,{_version:4,file_id:parentId,owner:{type:'character',id:'fixture.png'},chat_id_reference:'parent',bucket:{activeSessionId:'s1',sessions:[{id:'s1',name:'Saved conversation',created:1,messages:[{id:'m1',role:'user',content:'test',timestamp:1}]}]}});
const html='<!doctype html><meta charset="utf-8"><div id="extensionsMenu"></div><div id="extensions_settings"></div><div id="chat"></div><link rel="stylesheet" href="'+prefix+'sloth.css"><script type="module" src="/fixture.js"></script>';
const fixture = "(" + (async function fixtureMain(){
 const report={stages:[],errors:[],warnings:[],settingsWrites:0,metadataWrites:0};
 const pause=ms=>new Promise(r=>setTimeout(r,ms));let initialized=false;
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
 const app=await import('/scripts/extensions/third-party/sloth-copilot/index.js');
 await until(()=>initialized,'extension initialization');await pause(250);
 const s=ctx.extensionSettings.sloth_copilot;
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
 check(document.getElementById('slcp-sess-name').textContent==='No Sessions'||document.getElementById('slcp-sess-name').textContent==='대화방 없음','empty session display: '+document.getElementById('slcp-sess-name').textContent);
 for(let i=0;i<40;i++){ctx.chat.push({mes:'RP '+i,name:'Fixture',send_date:String(i)});await emit('MESSAGE_RECEIVED');}
 await pause(1000);await stage('open empty + 40 messages');
 check(s.contextDepth===15,'context depth grew');check(!ctx.chatMetadata.sloth_copilot,'empty view wrote metadata');
 for(let i=0;i<12;i++){await switchChat('open-'+i);await app.ensureCopilotChat();}
 await pause(1100);await stage('12 open chat switches');
 check(report.settingsWrites===0&&report.metadataWrites===0,'open navigation wrote host data');check(report.stages.at(-1).storage.upload===0,'empty navigation uploaded file');
 document.getElementById('slcp-ext-settings-btn').click();await until(()=>document.getElementById('slcp-settings-overlay').style.display==='flex','settings open');await pause(300);
 document.getElementById('slcp-sp-close').click();await pause(150);
 document.getElementById('slcp-min-btn').click();document.getElementById('slcp-wand-btn').click();await app.ensureCopilotChat();
 document.getElementById('slcp-close-btn').click();document.getElementById('slcp-wand-btn').click();await app.ensureCopilotChat();await pause(400);await stage('settings + minimize + hide/reopen');
 check(report.settingsWrites===0&&report.metadataWrites===0,'UI actions wrote host data');check(report.stages.at(-1).storage.upload===0,'UI actions uploaded a file');
 await switchChat('child',{sloth_copilot:{format:'v4',file_id:'sloth_copilot_sess_1000000000000_parent.json',chat_id:'parent'}});await app.ensureCopilotChat();await pause(300);await stage('inherited branch');
 check(ctx.chatMetadata.sloth_copilot.chat_id==='parent','parent link overwritten');check(report.stages.at(-1).storage.upload===0,'branch copied automatically');
 await switchChat('missing',{sloth_copilot:{format:'v4',file_id:'sloth_copilot_sess_1000000000001_missing.json',chat_id:'missing'}});await app.ensureCopilotChat();await pause(300);await stage('missing linked file');
 check(ctx.chatMetadata.sloth_copilot.file_id.endsWith('missing.json'),'missing link detached');check(report.settingsWrites===0&&report.metadataWrites===0,'passive navigation wrote host data');check(report.stages.at(-1).storage.upload===0&&report.stages.at(-1).storage.delete===0,'passive navigation modified files');
 await switchChat('intentional'); await app.ensureCopilotChat();
 document.getElementById('slcp-new-sess-btn').click();
 await until(()=>document.querySelector('.slcp-dialog-overlay .slcp-dialog-ok'),'new session dialog');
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
 if(p==='/counts')return send(counts);
 if(p==='/report'){const r=await body();send({ok:true});resolveReport(r);return}
 if(p==='/script.js')return send('export {};',200,'text/javascript');
 if(p==='/scripts/world-info.js')return send('export const selected_world_info=[]; export function getWorldInfoSettings(){return {}}',200,'text/javascript');
 if(p==='/scripts/utils.js')return send('export const noop=()=>{}',200,'text/javascript');
 if(p==='/api/files/verify'){counts.verify++;const b=await body();return send(Object.fromEntries(b.urls.map(u=>[u,files.has(u.split('/').at(-1))])))}
 if(p==='/api/files/upload'){counts.upload++;const b=await body();files.set(b.name,JSON.parse(Buffer.from(b.data,'base64').toString()));return send({path:'/user/files/'+b.name})}
 if(p==='/api/files/delete'){counts.delete++;const b=await body();files.delete(b.path.split('/').at(-1));return send({ok:true})}
 if(p.startsWith('/user/files/')){counts.read++;const value=files.get(decodeURIComponent(p.split('/').at(-1)));return send(value||{},value?200:404)}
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
const child=spawn(chrome,['--headless=new','--disable-gpu','--disable-extensions','--no-first-run','--disable-background-networking','--disable-default-apps','--no-default-browser-check','--user-data-dir='+profile,'http://127.0.0.1:'+port+'/'],{stdio:'ignore'});
let timeout;const r=await Promise.race([result,new Promise(resolve=>timeout=setTimeout(()=>resolve({pass:false,failure:'browser report timeout',counts}),25000))]);clearTimeout(timeout);
console.log(JSON.stringify(r,null,2));child.kill();server.close();setTimeout(()=>{try{fs.rmSync(profile,{recursive:true,force:true,maxRetries:3,retryDelay:100})}catch{}process.exit(r.pass?0:1)},500);
