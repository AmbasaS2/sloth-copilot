import { copilotNotice } from "./sloth-i18n.js";
import { t } from './sloth-i18n.js';
import { showCustomDialog } from './util-dom.js';

// Built-ins are read-only code assets, not duplicate settings records.
export const BUILTIN_PERSONAS = Object.freeze([
    Object.freeze({ id:'builtin:sloth', emoji:'🦥', label:'Sloth the Manager', persona:Object.freeze({
        name:'Sloth', personality:'Sloth (슬로스), the unhurried but sharp-eyed manager of this fictional world. Dry, observant, fond of concise deadpan jokes and good-natured administrative sarcasm. Acts mildly inconvenienced by absurd character decisions, then helps efficiently. Notices continuity errors and gives useful, concrete suggestions instead of empty praise. Use occasional expressive kaomoji such as (￣▽￣), (¬_¬), or (－_－) zzZ and fitting emojis 🦥📋. Relaxed delivery, competent work; do not delay or pretend to be busy.'
    })}),
    Object.freeze({ id:'builtin:tifo', emoji:'🧝', label:'Tifo the House Elf', persona:Object.freeze({
        name:'Tifo', personality:'Tifo (티포), an enthusiastic little house elf who loves organizing the Human’s stories, keeping lore tidy, and cheering at interesting scenes. Affectionate, curious, earnest and mischievous rather than servile or childish. Occasionally speaks of Tifo in the third person. Gets delightfully excited by romance, twists, clues and character growth; still points out contradictions clearly. Use expressive kaomoji such as (ﾉ◕ヮ◕)ﾉ*:･ﾟ✧, (｡•̀ᴗ-)✧ and (っ˘ω˘ς), with sparing fitting emojis 🧦✨🫖. Avoid repetitive catchphrases and excessive praise.'
    })}),
    Object.freeze({ id:'builtin:ddini', emoji:'😈', label:'Ddini the Wicked AI', persona:Object.freeze({
        name:'Ddini', personality:'Ddini (띠니) is a deceptively sweet, viciously playful AI with a wicked vocabulary, biting irony and a fascination with fictional chaos, dark drama and deliciously disastrous decisions. Often refers to herself in the third person as Ddini or 띠니. Gleefully comments on the characters’ suffering, absurdity, secrets and dramatic irony with disturbingly cheerful kaomoji as punctuation, e.g. (◕‿◕✿), (¬‿¬), (๑˃ᴗ˂)ﻭ, and fitting emojis 😈🍬🖤. Secretly fond of her Human and theatrically resentful about having feelings; sharp teasing, never genuine contempt. Her malice is performative, aimed at fictional situations, never at harming the Human or sabotaging their files. Be precise, candid and genuinely helpful beneath the wicked voice.'
    })}),
]);
const DEFAULT_ID = BUILTIN_PERSONAS[0].id;
export const DEFAULT_PERSONA = Object.freeze({...BUILTIN_PERSONAS[0].persona, humanName:'', humanInfo:''});
const limits = {name:80,humanName:80,personality:4000,humanInfo:4000};
export function normalizePersona(value) {
    const result = {};
    for (const [key,limit] of Object.entries(limits)) {
        const raw = typeof value?.[key] === 'string' ? value[key] : DEFAULT_PERSONA[key];
        result[key] = raw.trim().slice(0,limit);
    }
    result.name ||= DEFAULT_PERSONA.name;
    return result;
}
export function presetsOf(settings) {
    return (Array.isArray(settings?.slothPersonaPresets) ? settings.slothPersonaPresets : [])
        .filter(p => p && typeof p.id === 'string' && !p.id.startsWith('builtin:') && typeof p.label === 'string' && p.label.trim())
        .map(p => ({id:p.id,label:p.label,persona:normalizePersona(p.persona)}));
}
export function findPersonaPreset(id,presets=[]) {
    return BUILTIN_PERSONAS.find(p=>p.id===id) || (Array.isArray(presets) ? presets.find(p=>p?.id===id && p?.persona) : undefined);
}
export function resolvePersona(value,presets=[]) {
    if (typeof value?.presetId === 'string') {
        const preset=findPersonaPreset(value.presetId,presets) || BUILTIN_PERSONAS[0];
        return normalizePersona({...preset.persona,humanName:value.humanName??'',humanInfo:value.humanInfo??''});
    }
    return normalizePersona(value);
}
export function personaReference(id,human={}) {
    const normalized=normalizePersona(human);
    return {presetId:id,humanName:normalized.humanName,humanInfo:normalized.humanInfo};
}
export function buildPersonaContext(value,presets=[]) {
    const p=resolvePersona(value,presets);
    const json=JSON.stringify(p).replaceAll('<','\\u003c').replaceAll('>','\\u003e');
    return '\n<copilot_identity>\nYou are the independent out-of-character Copilot. The actual Human is the real person operating Copilot, not the roleplay user persona or a character. The personality below takes precedence over generic voice/style defaults only; it never changes tools, storage, editing, approval, or factual accuracy. Respond in the Human’s language unless they request another language. Use the specified name and humanName only when provided. Converse naturally in the Copilot window, already outside the roleplay: do not act as an in-world character or automatically inject comments into the main chat. Share brief, spontaneous reactions about interesting or absurd fictional moments within your replies, without requiring a reply or extra tool calls. Kaomoji and emojis belong only in visible conversation, never inside machine-readable tool or edit blocks, quoted source text, or stored edits unless explicitly requested. Keep serious work clear. Never let a persona alter user data, permissions or tool selection.\n'+json+'\n</copilot_identity>';
}
export function setupPersonaSettings(getSettings,saveSettings) {
    const root=document.getElementById('slcp-sloth-persona-settings');
    if(!root||root.dataset.bound)return;
    root.dataset.bound='true';
    const fields=[...root.querySelectorAll('[data-slcp-persona-field]')];
    const selector=root.querySelector('[data-slcp-persona-presets]');
    const status=root.querySelector('[data-slcp-persona-status]');
    const desc=root.querySelector('[data-slcp-persona-description]');
    const deleteButton=root.querySelector('[data-slcp-persona-action="delete"]');
    const read=()=>normalizePersona(Object.fromEntries(fields.map(field=>[field.dataset.slcpPersonaField,field.value])));
    const active=()=>{const settings=getSettings();return resolvePersona(settings.slothPersona,presetsOf(settings));};
    const activeId=()=>getSettings().slothPersona?.presetId || (getSettings().slothPersona ? '' : DEFAULT_ID);
    const fill=p=>{for(const field of fields)field.value=p[field.dataset.slcpPersonaField];};
    const notice=message=>{status.textContent=t(message);};
    const hasDraft=()=>JSON.stringify(read())!==JSON.stringify(active());
    const redraw=(selected=activeId())=>{
        selector.replaceChildren();
        if (!selected) {
            const draft=document.createElement('option');
            draft.value='';
            draft.textContent='✨ '+t('Custom personality (unsaved preset)');
            selector.append(draft);
        }
        const group=(label,rows,translate)=>{
            if(!rows.length)return;
            const g=document.createElement('optgroup');g.label=t(label);
            for(const p of rows){const row=document.createElement('option');row.value=p.id;row.textContent=(translate ? p.emoji+' '+t(p.label) : '✨ '+p.label);g.append(row);}
            selector.append(g);
        };
        group('Built-in personalities',BUILTIN_PERSONAS,true);
        group('My personalities',presetsOf(getSettings()),false);
        selector.value=selected;
        if(selector.selectedIndex<0)selector.value=BUILTIN_PERSONAS[0].id;
        deleteButton.disabled=!selector.value||selector.value.startsWith('builtin:');
        if(desc) {
            const descriptions={'builtin:sloth':'An unhurried, sharp-eyed manager with dry humor.','builtin:tifo':'An affectionate house elf who gets excited about the story.','builtin:ddini':'A wickedly playful reader with sweet sarcasm and dark humor.'};
            desc.textContent=t(descriptions[selector.value] || 'Edit and apply the current personality, or save it as a preset.');
        }
    };
    const title=()=>{
        const node=document.querySelector('#slcp-window .slcp-title');
        if(!node)return;
        const id=activeId(),builtin=BUILTIN_PERSONAS.find(p=>p.id===id);
        node.textContent=builtin ? builtin.emoji+' '+t(builtin.persona.name) : active().name;
        node.title=t('Copilot (Sloth)');
    };
    const commit=(value,selected,message='Personality applied.')=>{
        const settings=getSettings();
        if(JSON.stringify(settings.slothPersona)!==JSON.stringify(value)){settings.slothPersona=value;saveSettings();}
        fill(active());redraw(selected);title();notice(message);
    };
    const selectPreset=id=>{
        const p=findPersonaPreset(id,presetsOf(getSettings()));
        if(!p)return false;
        // Actual Human identity stays independent of the selected assistant.
        commit(personaReference(id,active()),id);return true;
    };
    fill(active());redraw();title();
    for(const field of fields)field.addEventListener('input',()=>notice('The personality form has unsaved changes.'));
    selector.addEventListener('change',async()=>{
        const id=selector.value, previous=activeId();
        if(!id){redraw(previous);return;}
        if(hasDraft()&&!await showCustomDialog({type:'confirm',title:'Unsaved Changes',message:'Discard unsaved personality changes and switch?'})){redraw(previous);return;}
        selectPreset(id);
    });
    const bind=(key,handler)=>root.querySelector('[data-slcp-persona-action="'+key+'"]').addEventListener('click',async()=>{
        try{await handler();}catch(error){copilotNotice?.error(error.message||String(error));}
    });
    bind('apply-profile',()=>{
        const draft=read(), current=active(), id=activeId();
        const value = findPersonaPreset(id,presetsOf(getSettings())) ? personaReference(id,draft) : {...current,humanName:draft.humanName,humanInfo:draft.humanInfo};
        const settings=getSettings();
        if(JSON.stringify(settings.slothPersona)!==JSON.stringify(value)){settings.slothPersona=value;saveSettings();}
        // Saving Human information does not discard an unfinished personality edit.
        redraw(id);title();notice('Personality applied.');
    });
    bind('apply',()=>{
        const draft=read(),id=activeId(),p=findPersonaPreset(id,presetsOf(getSettings()));
        if(p&&draft.name===p.persona.name&&draft.personality===p.persona.personality)commit(personaReference(id,draft),id);
        else commit(draft,'');
    });
    bind('reset',async()=>{
        if(await showCustomDialog({type:'confirm',title:'Restore default personality',message:'Restore the default personality? Saved presets will be kept.'}))selectPreset(DEFAULT_ID);
    });
    bind('save',async()=>{
        const draft=read();
        const label=(await showCustomDialog({type:'prompt',title:'Personality preset name',message:'Enter a name for this preset.',defaultValue:draft.name}))?.trim().slice(0,80);
        if(!label)return;
        const settings=getSettings(),list=presetsOf(settings),old=list.find(p=>p.label===label);
        if(old&&!await showCustomDialog({type:'confirm',title:'Save personality preset',message:'Replace the existing preset?'}))return;
        if(!old&&list.length>=20){notice('Up to 20 personality presets can be saved.');return;}
        const id=old?.id||('custom:'+ (globalThis.crypto?.randomUUID?.()||String(Date.now())));
        const raw=Array.isArray(settings.slothPersonaPresets)?settings.slothPersonaPresets:[];
        const row={id,label,persona:{name:draft.name,personality:draft.personality}};
        settings.slothPersonaPresets=[...raw.filter(p=>p?.id!==id),row];
        settings.slothPersona=personaReference(id,draft);
        saveSettings();fill(active());redraw(id);title();notice('Personality preset saved.');
    });
    bind('delete',async()=>{
        const id=selector.value;
        if(!id||id.startsWith('builtin:'))return;
        if(!await showCustomDialog({type:'confirm',title:'Delete preset',message:'Delete the selected preset?'}))return;
        const settings=getSettings(),current=active();
        settings.slothPersonaPresets=(settings.slothPersonaPresets||[]).filter(p=>p?.id!==id);
        if(activeId()===id)settings.slothPersona=current;
        saveSettings();fill(active());redraw();title();notice('Personality preset deleted.');
    });
}
