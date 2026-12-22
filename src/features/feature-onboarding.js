import { copilotNotice } from "../utils/sloth-i18n.js";
import { getSettings, saveSettings } from '../session.js';
import { el, action, modal } from '../ui/ui-expansion.js';
import { companionArtwork } from '../ui/ui-artwork.js';

export const TUTORIAL_STEPS = [
    { title: 'A separate space for your ideas', pose: 'wave', target: '#slcp-input', text: 'Ask for scene ideas, discuss your story, or draft edits here. Copilot has its own conversation, separate from your roleplay. This tour sends no AI requests.' },
    { title: 'Choose your connection', pose: 'think', target: '#slcp-sp-conn-source', settings: true, text: 'Copilot uses your current SillyTavern API by default. Choose Use Specific Profile to give it a different connection profile and model. A custom endpoint needs its own URL and model. You can change these here any time.' },
    { title: 'Decide what Copilot sees', pose: 'present', target: '#slcp-pick-btn', text: 'Ctx controls how many recent roleplay messages are included. Use this picker for specific messages instead. Pin a useful message to keep it in context; unpin it when you no longer need it.' },
    { title: 'Your editing workspace', pose: 'confident', target: '#slcp-menu-panel', menu: true, text: 'Open your Lorebook, Character, or Prompt Manager here. Ask Copilot for edits, then review the proposed changes before applying them. The Change Journal keeps the saved changes and available Undo actions.' },
    { title: 'See the request before sending', pose: 'present', target: '#slcp-inspect-btn', text: 'Context opens the Raw Context Payload: the assembled instructions, lore, memories, and messages for the next request. Use it whenever you want to understand what Copilot is receiving.' },
    { title: 'Ready when you are', pose: 'thumbs', target: '#slcp-input', text: 'Try “Help me plan the next scene” or ask a question about your characters. Quick Prompts save typing. You can replay this tour from Settings → Start tutorial whenever you like.' },
];

export function shouldOfferTutorial(settings) {
    return settings.enabled !== false && !settings.tutorialStatus && !settings.lastSeenVersion;
}

let activeTour = null;
let tourRequest = 0;

function companionImage(pose) {
    return companionArtwork[pose] || companionArtwork.wave;
}



export async function startTutorial() {
    if (getSettings().enabled === false) {
        copilotNotice?.info('Enable ST-Copilot to start the tutorial.', 'ST-Copilot');
        return;
    }
    activeTour?.stop(false);
    const request = ++tourRequest;
    const [{ showWindow }, settingsUI, firstImage] = await Promise.all([
        import('../ui/ui-window.js'), import('../ui/ui-settings.js'), companionImage('wave'),
    ]);
    if (request !== tourRequest) return;
    showWindow();
    settingsUI.closeSettingsPanel();
    const previousFocus = document.activeElement;
    const root = el('div', null, 'slcp-tutorial slcp-x-overlay');
    root.id = 'slcp-tutorial';
    const masks = Array.from({ length: 4 }, () => el('div', null, 'slcp-tutorial-mask'));
    const spotlight = el('div', null, 'slcp-tutorial-spotlight');
    spotlight.setAttribute('aria-hidden', 'true');
    const card = el('section', null, 'slcp-tutorial-card');
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-labelledby', 'slcp-tutorial-title');
    card.setAttribute('aria-describedby', 'slcp-tutorial-text');
    card.tabIndex = -1;
    const header = el('div', null, 'slcp-tutorial-header');
    const progress = el('span', '', 'slcp-tutorial-count');
    const skip = action('Skip tour', () => stop(false), 'slcp-tutorial-skip');
    header.append(progress, skip);
    const portrait = el('img', null, 'slcp-tutorial-companion');
    portrait.src = firstImage;
    portrait.alt = '';
    portrait.draggable = false;
    const title = el('h2'); title.id = 'slcp-tutorial-title';
    const text = el('p'); text.id = 'slcp-tutorial-text';
    const copy = el('div', null, 'slcp-tutorial-copy'); copy.setAttribute('aria-live', 'polite');
    copy.append(title, text);
    const speech = el('div', null, 'slcp-tutorial-speech'); speech.append(portrait, copy);
    const dots = el('div', null, 'slcp-tutorial-dots'); dots.setAttribute('aria-hidden', 'true');
    TUTORIAL_STEPS.forEach(() => dots.append(el('span')));
    const footer = el('div', null, 'slcp-tutorial-footer');
    const back = action('Back', () => showStep(index - 1));
    const next = action('Next', () => index === TUTORIAL_STEPS.length - 1 ? stop(true) : showStep(index + 1), 'slcp-action-btn slcp-tutorial-next');
    footer.append(back, dots, next);
    card.append(header, speech, footer);
    root.append(...masks, spotlight, card);
    document.body.append(root);
    root.addEventListener('click', event => event.stopPropagation());
    let index = 0, target = null, frame = 0, stopped = false, stepToken = 0;
    const listeners = new AbortController();
    const observer = new ResizeObserver(() => schedulePosition());
    observer.observe(card);
    const position = () => {
        frame = 0;
        if (stopped) return;
        const viewport = window.visualViewport;
        const left = viewport?.offsetLeft || 0, top = viewport?.offsetTop || 0;
        const width = viewport?.width || window.innerWidth, height = viewport?.height || window.innerHeight;
        const right = left + width, bottom = top + height;
        const rect = target?.getClientRects().length ? target.getBoundingClientRect() : { left, top, right: left, bottom: top };
        const x = Math.max(left, Math.min(right, rect.left - 7)), y = Math.max(top, Math.min(bottom, rect.top - 7));
        const r = Math.max(x, Math.min(right, rect.right + 7)), b = Math.max(y, Math.min(bottom, rect.bottom + 7));
        const areas = [[left, top, width, y - top], [left, y, x - left, b - y], [r, y, right - r, b - y], [left, b, width, bottom - b]];
        masks.forEach((mask, i) => { const [mx, my, mw, mh] = areas[i]; Object.assign(mask.style, { left: mx + 'px', top: my + 'px', width: Math.max(0, mw) + 'px', height: Math.max(0, mh) + 'px' }); });
        Object.assign(spotlight.style, { left: x + 'px', top: y + 'px', width: Math.max(0, r - x) + 'px', height: Math.max(0, b - y) + 'px' });
        card.style.maxHeight = Math.max(120, height - 24) + 'px';
        card.style.width = Math.min(390, width - 24) + 'px';
        const cw = card.offsetWidth, ch = card.offsetHeight;
        let cx, cy;
        if (right - r > cw + 28) { cx = r + 16; cy = y; }
        else if (x - left > cw + 28) { cx = x - cw - 16; cy = y; }
        else { cx = left + (width - cw) / 2; cy = y - top > ch + 28 ? y - ch - 16 : b + 16; }
        card.style.left = Math.max(left + 12, Math.min(right - cw - 12, cx)) + 'px';
        card.style.top = Math.max(top + 12, Math.min(bottom - ch - 12, cy)) + 'px';
    };
    function schedulePosition() { if (!frame && !stopped) frame = requestAnimationFrame(position); }
    function closeTourMenus() {
        document.getElementById('slcp-menu-panel')?.classList.remove('open');
        document.getElementById('slcp-menu-trigger')?.classList.remove('active');
    }
    function stop(complete) {
        if (stopped) return;
        stopped = true;
        stepToken++;
        listeners.abort(); observer.disconnect(); cancelAnimationFrame(frame);
        root.remove(); closeTourMenus();
        if (TUTORIAL_STEPS[index].settings) settingsUI.closeSettingsPanel();
        getSettings().tutorialStatus = complete ? 'completed' : 'skipped';
        saveSettings(); activeTour = null;
        if (complete) document.getElementById('slcp-input')?.focus();
        else if (previousFocus?.isConnected) previousFocus.focus();
    }
    async function showStep(value) {
        if (stopped || value < 0 || value >= TUTORIAL_STEPS.length) return;
        const token = ++stepToken;
        if (target) observer.unobserve(target);
        index = value;
        const step = TUTORIAL_STEPS[index];
        closeTourMenus();
        if (step.settings) await settingsUI.openSettingsPanel('global');
        else settingsUI.closeSettingsPanel();
        if (step.menu) {
            document.getElementById('slcp-menu-panel')?.classList.add('open');
            document.getElementById('slcp-menu-trigger')?.classList.add('active');
        }
        target = document.querySelector(step.target);
        if (step.settings) target = target?.closest('.slcp-sp-group') || target;
        target?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
        if (target) observer.observe(target);
        title.textContent = step.title; text.textContent = step.text;
        progress.textContent = `QUICK TOUR · ${index + 1} / ${TUTORIAL_STEPS.length}`;
        back.disabled = index === 0;
        next.textContent = index === TUTORIAL_STEPS.length - 1 ? 'Finish' : 'Next';
        [...dots.children].forEach((dot, i) => dot.classList.toggle('active', i === index));
        position();
        next.focus({ preventScroll: true });
        const src = await companionImage(step.pose);
        if (!stopped && token === stepToken) portrait.src = src;
    }
    window.addEventListener('resize', schedulePosition, { signal: listeners.signal });
    window.visualViewport?.addEventListener('resize', schedulePosition, { signal: listeners.signal });
    window.visualViewport?.addEventListener('scroll', schedulePosition, { signal: listeners.signal });
    document.addEventListener('scroll', schedulePosition, { capture: true, passive: true, signal: listeners.signal });
    document.addEventListener('keydown', event => {
        if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); stop(false); }
    }, { capture: true, signal: listeners.signal });
    root.addEventListener('keydown', event => {
        if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); stop(false); }
        if (event.key === 'Tab') {
            const controls = [skip, back, next].filter(node => !node.disabled);
            if (document.activeElement === (event.shiftKey ? controls[0] : controls.at(-1))) {
                event.preventDefault(); (event.shiftKey ? controls.at(-1) : controls[0]).focus();
            }
        }
    }, { signal: listeners.signal });
    getSettings().tutorialStatus = 'in-progress'; saveSettings();
    activeTour = { stop };
    await showStep(0);
}

export function setupOnboarding() {
    // A tutorial is available when requested; never open a modal or write state on idle boot.
    document.querySelectorAll('.slcp-start-tutorial').forEach(button => button.addEventListener('click', startTutorial));
    return false;
}
