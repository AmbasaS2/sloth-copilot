import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {subjectHits} from '../src/utils/subject-anchor.js';
// Isolate the real patch routines from the SillyTavern UI debug dependency.
const code = readFileSync(new URL('../src/utils/util-text.js',import.meta.url),'utf8')
    .replace(/^import .*$/gm,'').replace(/^export /gm,'');
const [patch,field] = Function('subjectHits','_dbgAdd',code+'\nreturn [applyChatPatch,applySearchReplaceToField]')(subjectHits,()=>{});
const src='그가 나에게 다가와 조심스럽게 손을 내밀었다.';
test('chat patches resolve an expanded subject and preserve surrounding text',()=>{
    assert.equal(patch(src,'에이잭스가 나에게','그녀에게').result,'그녀에게 다가와 조심스럽게 손을 내밀었다.');
    assert.equal(patch(src,'에이잭스가 나에게 다가와 || 손을 내밀었다','끝').result,'끝.');
    assert.equal(patch('“He took my hand.”','“Niko took my','“I took his').result,'“I took his hand.”');
    assert.equal(field(src,'에이잭스가 나에게','X').matched,false);
});
test('exact anchors win, repeated and missing subjects do not change the text',()=>{
    assert.equal(patch(src+' 에이잭스가 나에게','에이잭스가 나에게','X').result,src+' X');
    assert.equal(patch(src+' 그녀가 나에게','에이잭스가 나에게','X').reason,'ambiguous');
    assert.equal(patch(src,'에이잭스가 너에게','X').result,src);
    assert.equal(patch('친구가 나에게','에이잭스가 나에게','X').result,'친구가 나에게');
});
