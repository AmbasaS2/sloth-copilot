import { t } from '../utils/sloth-i18n.js';
import { icon } from './ui-icons.js';

const groupSelector = '.slcp-sp-group';
const headerSelector = ':scope > .slcp-sp-group-title';
function setExpanded(group, expanded) {
    const button = group?.querySelector(':scope > .slcp-sp-group-title > .slcp-fold-toggle');
    if (!button) return;
    group.classList.toggle('slcp-folded', !expanded);
    button.setAttribute('aria-expanded', String(expanded));
}
export function revealSettingsControl(control) {
    for (let node = control; node; node = node.parentElement) {
        if (node.matches?.(groupSelector)) setExpanded(node, true);
        if (node.matches?.('details')) node.open = true;
    }
}
function reorder(parent, controls) {
    if (!parent) return;
    let cursor = parent.firstElementChild;
    for (const selector of controls) {
        const group = parent.querySelector(selector)?.closest(groupSelector);
        if (!group || group.parentElement !== parent) continue;
        if (group !== cursor) parent.insertBefore(group, cursor);
        cursor = group.nextElementSibling;
    }
}
function bindGroup(group, expanded) {
    const header = group.querySelector(headerSelector);
    if (!header || header.querySelector('button,input,select,a,textarea')) return;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'slcp-fold-toggle';
    const title = document.createElement('span');
    title.className = 'slcp-fold-label';
    while (header.firstChild) title.append(header.firstChild);
    button.append(title, icon('chevron','slcp-fold-chevron'));
    header.append(button);
    setExpanded(group, expanded);
}
function bindRoot(root, groups, openGroups) {
    if (!root || root.dataset.slothFoldBound) return;
    root.dataset.slothFoldBound = '1';
    for (const group of groups) bindGroup(group, openGroups.has(group));
    root.addEventListener('click', event => {
        const button = event.target.closest?.('.slcp-fold-toggle');
        if (!button || !root.contains(button)) return;
        setExpanded(button.closest(groupSelector), button.getAttribute('aria-expanded') !== 'true');
    });
}
export function setupSlothLayout() {
    const overlay = document.getElementById('slcp-settings-overlay');
    const global = document.getElementById('slcp-sp-pane-global');
    if (!overlay || !global || overlay.dataset.slcpPurposeLayout) return;
    overlay.dataset.slcpPurposeLayout = '1';
    const appearance = document.getElementById('slcp-sp-pane-appearance');
    const manage = document.getElementById('slcp-sp-pane-about');
    const common = document.getElementById('slcp-sp-enabled')?.closest(groupSelector);
    const connection = global.querySelector('#slcp-sp-conn-source')?.closest(groupSelector);
    const persona = document.getElementById('slcp-sloth-persona-settings');
    const theme = document.getElementById('slcp-sp-theme-section')?.closest(groupSelector);
    const background = document.getElementById('slcp-sp-bg-settings')?.closest(groupSelector);
    const controls = ['#slcp-sp-hotkey-enabled','#slcp-sp-sound-unfocused','#slcp-sp-ghost-opacity'];
    const data = document.getElementById('slcp-sp-clear-sessions')?.closest(groupSelector);
    const makeGroup = (label,glyph) => {
        const group=document.createElement('div');group.className='slcp-sp-group';
        const header=document.createElement('div');header.className='slcp-sp-group-title';
        header.append(icon(glyph),document.createTextNode(' '+t(label)));group.append(header);
        return group;
    };
    if (common && appearance) {
        const display=makeGroup('Window and controls','settings');
        const floating=common.querySelector('#slcp-sp-icon-persistent')?.closest('label');
        const opacity=common.querySelector('#slcp-sp-opacity-slider')?.closest('.slcp-sp-field');
        const advanced=common.querySelector('details');
        const changes=common.querySelector('#slcp-sp-changelog-auto')?.closest('label');
        const buttons=common.querySelector('.slcp-sloth-button-row');
        const extra=makeGroup('Updates and help','info');
        if (changes) extra.append(changes);
        if (buttons) buttons.remove(); // identical actions already exist in Project information
        if (extra.children.length>1) manage?.prepend(extra);
        for (const node of [floating,opacity,advanced]) if(node) display.append(node);
        appearance.append(display);
        for (const node of [theme,background,...controls.map(id=>global.querySelector(id)?.closest(groupSelector))]) if(node) appearance.append(node);
        if (data) manage?.prepend(data);
    }
    reorder(global, ['#slcp-sp-enabled','#slcp-sloth-persona-settings','#slcp-sp-conn-source','#slcp-sp-include-persona','#slcp-sp-char-edit-enabled','#slcp-sp-lb-ai-enabled','#slcp-sp-chat-edit-enabled','#slcp-sp-native-proposals','#slcp-sp-sysprompt']);
    if (persona && common) common.after(persona);
    // Context and edit permissions are distinct: a read switch does not turn off editing.
    for (const [id,caption] of [
        ['global','Common AI settings apply unless a conversation has its own settings.'],
        ['appearance','Change Copilot appearance and window behavior without affecting SillyTavern itself.'],
        ['memory','Manage what Copilot remembers outside the RP story.'],
        ['tools','Choose the information Copilot can look up during a reply.'],
        ['prompts','Keep frequently used requests ready to insert into the chat input.'],
        ['about','Manage files, help and project information.'],
    ]) {
        const pane=document.getElementById('slcp-sp-pane-'+id);
        if(!pane)continue;
        const intro=document.createElement('p');intro.className='slcp-purpose-intro';intro.textContent=t(caption);
        pane.prepend(intro);
    }
    const info=manage?.querySelector('.slcp-about-simple');
    if(info){const group=makeGroup('Project information','info');info.before(group);group.append(info);}
    const open = new Set([common,persona,appearance?.querySelector(groupSelector),theme]);
    for (const paneId of ['prompts','session','memory','tools']) {
        const groups=document.getElementById('slcp-sp-pane-'+paneId)?.querySelectorAll(':scope > .slcp-sp-group') || [];
        if(groups.length) open.add(groups[0]);
        if(['tools','prompts','memory'].includes(paneId)&&groups.length>1)open.add(groups[1]);
    }
    if(data)open.add(data);
    if(info)open.add(info.closest(groupSelector));
    bindRoot(overlay, overlay.querySelectorAll('.slcp-sp-tab-pane > .slcp-sp-group'), open);
    document.getElementById('slcp-open-full-settings')?.addEventListener('click', () => import('./ui-settings.js').then(m => m.openSettingsPanel()));
}
