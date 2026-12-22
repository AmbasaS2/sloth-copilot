import test from 'node:test';
import assert from 'node:assert/strict';
import { createDataStore, DATA_FORMAT } from '../src/utils/sloth-data-store.js';
function fixture(initial={}, remote=null) {
    const host=structuredClone(initial), io={remote:structuredClone(remote),reads:0,writes:0,hostSaves:0,fail:false,corrupt:false};
    const store=createDataStore({source:()=>host,read:async()=>{io.reads++;return structuredClone(io.remote);},write:async payload=>{io.writes++;if(io.fail)throw Error('offline');io.remote=structuredClone(payload);if(io.corrupt)io.remote.data.memories={};},saveHost:()=>io.hostSaves++,debounceMs:60000});
    return {host,io,store};
}
test('idle and empty open perform no upload or host save', async()=>{
    const {store,io}=fixture();
    assert.equal(io.reads,0);
    assert.equal(store.isReady(),false);
    await store.ensure(); assert.equal(io.writes,0);assert.equal(io.hostSaves,0);
});
test('legacy settings are removed only after verified server migration',async()=>{
    const legacy={memories:{m:{key:'a',value:'original'}},sessions:{char:{chat:{sessions:[{id:'x',messages:[]}]}}}};
    const {host,io,store}=fixture(legacy);
    await store.ensure();
    assert.equal(io.writes,1);
    assert.deepEqual(io.remote.data.memories,legacy.memories);
    assert.deepEqual(io.remote.data.sessions,legacy.sessions);
    assert.equal(host.memories,undefined);assert.equal(host.sessions,undefined);assert.equal(host.slothDataFormat,1);
});
test('failed or mismatched migration preserves settings and blocks initialization',async()=>{
    for(const mode of ['fail','corrupt']){
        const {host,io,store}=fixture({memories:{m:{value:'keep'}}});
        io[mode]=true;
        await assert.rejects(store.ensure());
        assert.equal(host.memories.m.value,'keep');assert.equal(host.slothDataFormat,undefined);assert.equal(store.isReady(),false);
    }
});
test('actual change is coalesced, same stable file gets next revision',async()=>{
    const {host,io,store}=fixture();await store.ensure();
    store.get().memories.m={value:'one'};store.markDirty();
    store.get().memories.m.value='two';store.markDirty();
    assert.equal(await store.flush(),true);
    assert.equal(io.writes,1);assert.equal(io.remote.revision,1);assert.equal(io.remote.data.memories.m.value,'two');
    store.get().memories.m.value='three';store.markDirty();await store.flush();
    assert.equal(io.remote.revision,2);assert.equal(io.writes,2);assert.equal(host.memories,undefined);
});
test('new remote revision blocks overwrite and keeps exportable local draft',async()=>{
    const {io,store}=fixture();await store.ensure();
    store.get().memories.m={value:'first'};store.markDirty();await store.flush();
    io.remote.revision++;io.remote.writeId='another';io.remote.data.memories.m.value='other device';
    store.get().memories.m.value='my draft';store.markDirty();
    assert.equal(await store.flush(),false);assert.equal(io.writes,1);assert.equal(io.remote.data.memories.m.value,'other device');
    assert.equal(store.exportDraft().data.memories.m.value,'my draft');assert.equal(store.status().unsaved,true);
});
test('missing migrated file is never silently recreated',async()=>{
    const {io,store}=fixture({slothDataFormat:1});
    await assert.rejects(store.ensure(),/missing/);assert.equal(io.writes,0);
});
test('unconfirmed upload retains local draft; retry verifies existing write',async()=>{
    const host={},io={remote:null,writes:0,failRead:false};
    const store=createDataStore({source:()=>host,read:async()=>{if(io.failRead){io.failRead=false;throw Error('read failed');}return structuredClone(io.remote);},write:async p=>{io.remote=structuredClone(p);io.writes++;io.failRead=true;},saveHost:()=>{},debounceMs:60000});
    await store.ensure();store.get().memories.a={value:'safe'};store.markDirty();
    assert.equal(await store.flush(),false);assert.equal(store.status().unsaved,true);
    assert.equal(await store.retry(),true);assert.equal(io.writes,1);
    assert.equal(store.status().unsaved,false);
});
test('legacy conflict does not delete or replace either source',async()=>{
    const initial=fixture({memories:{m:{value:'remote'}}});await initial.store.ensure();
    const {host,io,store}=fixture({memories:{m:{value:'local'}}},initial.io.remote);
    await assert.rejects(store.ensure(),/differ/);
    assert.equal(io.writes,0);assert.equal(host.memories.m.value,'local');assert.equal(io.remote.data.memories.m.value,'remote');
});
