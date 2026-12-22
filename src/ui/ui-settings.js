import { copilotNotice, copilotNoticeFormat, copilotNoticeDetail } from "../utils/sloth-i18n.js";
import { t as auditLabel } from '../utils/sloth-i18n.js';
import { localizedAction as auditAction } from './ui-expansion.js';
import { t as uiText } from '../utils/sloth-i18n.js';
import { t, localizeTemplate } from '../utils/sloth-i18n.js';
import { CHANGELOG, THEME_PRESETS, THEME_VAR_DEFS, THEME_CSS_MAP, EXT_DISPLAY, DEFAULT_SYSTEM_PROMPT, DEFAULT_CHAR_EDIT_DIRECTIVE, DEFAULT_LB_MANAGE_PROMPT, DEFAULT_CHAT_EDIT_DIRECTIVE, TOOL_DEFINITIONS, DEFAULT_TOOLS_PROMPT, DEFAULT_MEMORY_PROMPT, I, DEFAULT_QP_ICON, getQPIconLabel, renderQPIcon } from '../constants.js';
import { state } from '../state.js';
import { DEFAULT_CONTEXT_ACKNOWLEDGEMENT, getSettings, saveSettings, getEffectiveSettings, setSessionOverride, clearAllSessionOverrides, getBindingKey, hasSessionOverrides, saveSessionsToMetadata, getCurrentSession, getSessionOverrides, getChatBucket, initChatBucket, captureChatStorageBinding, isChatStorageBindingCurrent, getSessionActivationToken, isActiveSessionReady } from '../session.js';
import { showCustomDialog, escHtml } from '../utils/util-dom.js';
import { applyCustomTheme, bringWindowToFront } from './ui-window.js';
import { showColorPicker } from '../utils/util-colorpicker.js';
import { _dbgAdd } from '../utils/util-debug.js';
import { DEFAULT_PROMPT_EDITING_INSTRUCTIONS } from '../features/feature-prompt-defaults.js';
import { modal, el, action } from './ui-expansion.js';
import { copyText } from '../utils/util-dom.js';
import { renderDiffSplit } from '../utils/util-diff.js';
import { defaultPromptRevision, markDefaultPromptSeen } from '../features/feature-default-prompt-versions.js';

function setupDefaultPromptPreviews() {
    const prompts = [
        ['reset-prompt','System prompt',DEFAULT_SYSTEM_PROMPT],
        ['reset-char-edit-prompt','Character editing',DEFAULT_CHAR_EDIT_DIRECTIVE],
        ['reset-lb-prompt','Lorebook editing',DEFAULT_LB_MANAGE_PROMPT],
        ['reset-chat-edit-prompt','Chat editing',DEFAULT_CHAT_EDIT_DIRECTIVE],
        ['reset-memory-prompt','Memory instructions',DEFAULT_MEMORY_PROMPT],
        ['reset-prompt-editing','Prompt editing instructions',DEFAULT_PROMPT_EDITING_INSTRUCTIONS],
        ['tools-reset','Tool instructions',DEFAULT_TOOLS_PROMPT],
        ['reset-context-ack','Context acknowledgement',DEFAULT_CONTEXT_ACKNOWLEDGEMENT],
    ];
    const settings = getSettings();
    for (const [suffix, title, text] of prompts) {
        const result = defaultPromptRevision(settings, suffix, text);
        const { revision } = result;
        for (const prefix of ['slcp-', 'slcp-sp-']) {
            const reset = document.getElementById(prefix + suffix);
            if (!reset || reset.parentElement.querySelector(`[data-preview-for="${prefix + suffix}"]`)) continue;
            const preview = auditAction('Preview default', () => {
                const view = modal('slcp-default-prompt-preview', 'Default · ' + title, { wide: true, animate: true });
                view.body.append(el('p', auditLabel('Compare the previous built-in default with the current one. Your saved prompt is kept until you choose Reset to Default.'), 'slcp-x-intro'));
                const diff = el('div', null, 'slcp-default-prompt-diff');
                diff.innerHTML = renderDiffSplit(revision.previous, revision.current);
                const headings = diff.querySelectorAll('th');
                if (headings[0]) headings[0].textContent = 'Previous default';
                if (headings[1]) headings[1].textContent = 'Current default';
                view.body.append(diff, auditAction('Copy default', () => copyText(text)));
                markDefaultPromptSeen(settings, suffix);
                document.querySelectorAll('[data-default-prompt]').forEach(button => {
                    if (button.dataset.defaultPrompt !== suffix) return;
                    button.querySelector('.slcp-default-update')?.remove();
                    button.setAttribute('aria-label', 'Preview default · ' + title);
                });
            }, 'slcp-action-btn slcp-default-prompt-preview', true);
            preview.prepend(Object.assign(document.createElement('i'), { className: 'fa-regular fa-eye' }));
            preview.dataset.previewFor = prefix + suffix;
            preview.dataset.defaultPrompt = suffix;
            preview.setAttribute('aria-label', 'Preview default · ' + title + (!revision.seen ? ' · Updated default available' : ''));
            if (!revision.seen) {
                const badge = el('span', auditLabel('Updated'), 'slcp-default-update');
                badge.title = 'The built-in default changed. View the diff to see what is new.';
                preview.append(badge);
            }
            const row = document.createElement('div');
            row.className = 'slcp-prompt-actions';
            reset.before(row);
            row.append(preview, reset);
        }
    }
}

// ─── Settings Registry ────────────────────────────────────────────────────────
//
// FIELDS:
//   key             — key in the settings object
//   stId            — element id in the ST-drawer (null if none)
//   spId            — element id in the overlay (null if none)
//   type            — 'checkbox' | 'input' | 'textarea' | 'select' | 'slider'
//   toVal           — transforms el.value before saving (optional)
//   fromSetting     — s => val, how to read from settings for display (optional)
//   stValId/spValId — ID of the display span for sliders
//   valFmt          — v => string, formatting for slider values
//   onChange        — (val) => void, side effect after saving
//   updCtx          — update token counter
//   profileKey      — include in configuration profiles

const _SETTINGS_DEF = [
    // ── General ──────────────────────────────────────────────────────────────
    { key: 'enabled', stId: 'slcp-enabled', spId: 'slcp-sp-enabled', type: 'checkbox',
      onChange: val => {
          const btn = document.getElementById('slcp-wand-btn');
          if (btn) btn.style.display = val ? '' : 'none';
          if (!val) import('./ui-window.js').then(m => m.hideWindow());
          import('./ui-window.js').then(m => {
              m.updateIconVisibility(document.getElementById('slcp-dock-icon'));
              m.setupHotkey();
          });
      }
    },
    { key: 'hotkeyEnabled',        stId: 'slcp-hotkey-enabled',        spId: 'slcp-sp-hotkey-enabled',        type: 'checkbox' },
    { key: 'hotkey',               stId: 'slcp-hotkey',                spId: 'slcp-sp-hotkey',                type: 'input',
      onChange: () => import('./ui-window.js').then(m => m.setupHotkey()) },
    { key: 'commandPaletteHotkeyEnabled', stId: 'slcp-palette-hotkey-enabled', spId: 'slcp-sp-palette-hotkey-enabled', type: 'checkbox' },
    { key: 'commandPaletteHotkey', stId: 'slcp-palette-hotkey', spId: 'slcp-sp-palette-hotkey', type: 'input' },
    { key: 'searchHotkeyEnabled',  stId: 'slcp-search-hotkey-enabled', spId: 'slcp-sp-search-hotkey-enabled', type: 'checkbox',
      onChange: () => import('./ui-chat.js').then(m => m.setupSearchHotkey()) },
    { key: 'searchHotkey',         stId: 'slcp-search-hotkey',         spId: 'slcp-sp-search-hotkey',         type: 'input',
      onChange: () => import('./ui-chat.js').then(m => m.setupSearchHotkey()) },
    { key: 'floatingIconPersistent', stId: 'slcp-icon-persistent', spId: 'slcp-sp-icon-persistent', type: 'checkbox',
      onChange: () => import('./ui-window.js').then(m => m.updateIconVisibility(document.getElementById('slcp-dock-icon'))) },
    { key: 'wobbleWindow',   stId: 'slcp-wobble-window',  spId: 'slcp-sp-wobble-window', type: 'checkbox', fromSetting: s => s.wobbleWindow !== false },
    { key: 'performanceMode', stId: 'slcp-perf-mode', spId: 'slcp-sp-perf-mode', type: 'checkbox',
      onChange: () => import('./ui-window.js').then(m => m.applyCustomTheme(getSettings().customTheme || THEME_PRESETS.default)) },
    { key: 'ghostModeHotkeyEnabled', stId: 'slcp-ghost-hotkey-enabled', spId: 'slcp-sp-ghost-hotkey-enabled', type: 'checkbox',
      onChange: () => import('./ui-window.js').then(m => m.setupGhostHotkey()) },
    { key: 'ghostModeHotkey', stId: 'slcp-ghost-hotkey', spId: 'slcp-sp-ghost-hotkey', type: 'input',
      onChange: () => import('./ui-window.js').then(m => m.setupGhostHotkey()) },
    { key: 'changelogAutoShow',    stId: null, spId: 'slcp-sp-changelog-auto', type: 'checkbox' },
    { key: 'includeSummaryception', stId: 'slcp-include-summaryception', spId: 'slcp-sp-include-summaryception', type: 'checkbox', fromSetting: s => s.includeSummaryception !== false },
    { key: 'useAspectEvolutia',    stId: 'slcp-use-aspect-evolutia',    spId: 'slcp-sp-use-aspect-evolutia',    type: 'checkbox', fromSetting: s => s.useAspectEvolutia !== false },
    { key: 'autoExpandMacros',     stId: 'slcp-auto-expand-macros',     spId: 'slcp-sp-auto-expand-macros',     type: 'checkbox' },
    { key: 'includeHiddenMessages', stId: 'slcp-include-hidden-msgs',   spId: 'slcp-sp-include-hidden-msgs',    type: 'checkbox', updCtx: true },
    { key: 'completionSoundOnlyWhenUnfocused', stId: 'slcp-sound-unfocused', spId: 'slcp-sp-sound-unfocused',  type: 'checkbox' },

    // ── Sliders ───────────────────────────────────────────────────────────────
    { key: 'opacity', stId: 'slcp-opacity-slider', spId: 'slcp-sp-opacity-slider', type: 'slider', toVal: Number,
      stValId: 'slcp-opacity-val', spValId: 'slcp-sp-opacity-val', valFmt: v => `${v}%`,
      onChange: val => { const w = document.getElementById('slcp-window'); if (w && !state.ghostModeActive) w.style.opacity = (val / 100).toString(); } },
    { key: 'ghostModeOpacity', stId: 'slcp-ghost-opacity', spId: 'slcp-sp-ghost-opacity', type: 'slider', toVal: Number,
      stValId: 'slcp-ghost-opacity-val', spValId: 'slcp-sp-ghost-opacity-val', valFmt: v => `${v}%`,
      onChange: val => { const w = document.getElementById('slcp-window'); if (w && state.ghostModeActive) w.style.opacity = (val / 100).toString(); } },

    // ── Connection ────────────────────────────────────────────────────────────
    { key: 'connectionSource',  stId: 'slcp-conn-source',  spId: 'slcp-sp-conn-source',  type: 'select', profileKey: true, onChange: _applyConnectionSourceVisibility },
    { key: 'connectionProfileId', stId: 'slcp-conn-profile', spId: 'slcp-sp-conn-profile', type: 'select', profileKey: true },
    { key: 'customUrl',   stId: 'slcp-custom-url',   spId: 'slcp-sp-custom-url',   type: 'input', profileKey: true },
    { key: 'customKey',   stId: 'slcp-custom-key',   spId: 'slcp-sp-custom-key',   type: 'input', profileKey: true },
    { key: 'customModel', stId: 'slcp-custom-model', spId: 'slcp-sp-custom-model', type: 'input', profileKey: true },
    { key: 'maxTokens',   stId: 'slcp-max-tokens',   spId: 'slcp-sp-max-tokens',   type: 'input', toVal: Number, profileKey: true },

    // ── Context ───────────────────────────────────────────────────────────────
    { key: 'contextDepth', stId: 'slcp-depth-slider', spId: 'slcp-sp-depth-slider', type: 'slider', toVal: Number,
      stValId: 'slcp-depth-val', spValId: 'slcp-sp-depth-val', updCtx: true, profileKey: true },
    { key: 'contextAcknowledgementEnabled', stId: null, spId: 'slcp-sp-context-ack-enabled', type: 'checkbox', updCtx: true, profileKey: true,
      onChange: () => _resetOvElToEffective('contextAcknowledgementEnabled') },
    { key: 'contextAcknowledgementText', stId: null, spId: 'slcp-sp-context-ack-text', type: 'textarea', updCtx: true, profileKey: true,
      onChange: () => _resetOvElToEffective('contextAcknowledgementText') },
    { key: 'localHistoryLimit',   stId: 'slcp-history-limit',    spId: 'slcp-sp-history-limit',    type: 'input',    toVal: Number, updCtx: true, profileKey: true },
    { key: 'includeUserPersonality', stId: 'slcp-include-persona', spId: 'slcp-sp-include-persona', type: 'checkbox', updCtx: true, profileKey: true },
    { key: 'includeAlternateSwipes', stId: 'slcp-include-alt-swipes', spId: 'slcp-sp-include-alt-swipes', type: 'checkbox', updCtx: true, profileKey: true },
    { key: 'applyRegexToContext', stId: 'slcp-apply-regex', spId: 'slcp-sp-apply-regex', type: 'checkbox', updCtx: true, profileKey: true },
    { key: 'reasoningTrimStrings', stId: 'slcp-reasoning-trim', spId: 'slcp-sp-reasoning-trim', type: 'textarea', profileKey: true },

    { key: 'includeSystemPrompt', stId: 'slcp-import-default', spId: 'slcp-sp-import-default', type: 'checkbox', profileKey: true, updCtx: true },
    { key: 'nativePromptProposals', stId: 'slcp-native-proposals', spId: 'slcp-sp-native-proposals', type: 'checkbox', profileKey: true, updCtx: true },
    { key: 'promptProposalGuidance', stId: 'slcp-proposal-guidance', spId: 'slcp-sp-proposal-guidance', type: 'textarea', profileKey: true, updCtx: true,
      fromSetting: s => s.promptProposalGuidance || DEFAULT_PROMPT_EDITING_INSTRUCTIONS,
      toVal: v => v.trim() === DEFAULT_PROMPT_EDITING_INSTRUCTIONS.trim() ? '' : v },
    { key: 'requireMemoryApproval', stId: 'slcp-memory-approval', spId: 'slcp-sp-memory-approval', type: 'checkbox', updCtx: true },

    // ── Prompts ───────────────────────────────────────────────────────────────
    { key: 'systemPrompt', stId: 'slcp-sysprompt', spId: 'slcp-sp-sysprompt', type: 'textarea', updCtx: true, profileKey: true,
      fromSetting: s => s.systemPrompt || DEFAULT_SYSTEM_PROMPT,
      toVal: v => v.trim() === DEFAULT_SYSTEM_PROMPT.trim() ? '' : v },

    // ── Character Edit ────────────────────────────────────────────────────────
    { key: 'charEditAIEnabled', stId: 'slcp-char-edit-enabled', spId: 'slcp-sp-char-edit-enabled', type: 'checkbox', updCtx: true, profileKey: true },
    { key: 'charEditPrompt', stId: 'slcp-char-edit-prompt', spId: 'slcp-sp-char-edit-prompt', type: 'textarea', updCtx: true, profileKey: true,
      fromSetting: s => s.charEditPrompt || DEFAULT_CHAR_EDIT_DIRECTIVE.trim(),
      toVal: v => v.trim() === DEFAULT_CHAR_EDIT_DIRECTIVE.trim() ? '' : v },

    // ── Lorebook ──────────────────────────────────────────────────────────────
    { key: 'lorebookAIManageEnabled', stId: 'slcp-lb-ai-enabled-st', spId: 'slcp-sp-lb-ai-enabled', type: 'checkbox', profileKey: true },
    { key: 'lorebookAutoKeyword', stId: 'slcp-lb-auto-kw-st', spId: 'slcp-sp-lb-auto-kw', type: 'checkbox', profileKey: true,
      onChange: () => {
          const s = getSettings();
          import('../features/feature-lorebook-engine.js').then(async m => {
              await m.buildLorebookContextBlock(s);
              import('../features/feature-lorebook-ui.js').then(ui => {
                  ui.updateLBFooterInfo();
                  if (state.lbActiveBook) ui.renderEntryList(state.lbActiveBook, state.lbSearchQuery);
              });
          });
      }
    },
    { key: 'lorebookManagePrompt', stId: 'slcp-lb-manage-prompt', spId: 'slcp-sp-lb-manage-prompt', type: 'textarea', profileKey: true,
      fromSetting: s => s.lorebookManagePrompt || DEFAULT_LB_MANAGE_PROMPT,
      toVal: v => v.trim() === DEFAULT_LB_MANAGE_PROMPT.trim() ? '' : v },
    { key: 'lorebookSTScanDepth',     stId: 'slcp-lb-st-scan-depth',      spId: 'slcp-sp-lb-st-scan-depth',      type: 'input', toVal: Number, profileKey: true },
    { key: 'lorebookCopilotScanDepth', stId: 'slcp-lb-copilot-scan-depth', spId: 'slcp-sp-lb-copilot-scan-depth', type: 'input', toVal: Number, profileKey: true },

    // ── Chat Edit ─────────────────────────────────────────────────────────────
    { key: 'chatEditAIEnabled', stId: 'slcp-chat-edit-enabled-st', spId: 'slcp-sp-chat-edit-enabled', type: 'checkbox', updCtx: true, profileKey: true },
    { key: 'chatEditPrompt', stId: 'slcp-chat-edit-prompt-st', spId: 'slcp-sp-chat-edit-prompt', type: 'textarea', updCtx: true, profileKey: true,
      fromSetting: s => s.chatEditPrompt || DEFAULT_CHAT_EDIT_DIRECTIVE.trim(),
      toVal: v => v.trim() === DEFAULT_CHAT_EDIT_DIRECTIVE.trim() ? '' : v },

    // ── Memory ────────────────────────────────────────────────────────────────
    { key: 'memoryEnabled',      stId: 'slcp-memory-enabled', spId: 'slcp-sp-memory-enabled', type: 'checkbox', updCtx: true },
    { key: 'memoryInject',       stId: 'slcp-memory-inject',  spId: 'slcp-sp-memory-inject',  type: 'checkbox', updCtx: true },
    { key: 'memoryNotify',       stId: null,                 spId: 'slcp-sp-memory-notify',  type: 'checkbox' },
    { key: 'memoryManagePrompt', stId: 'slcp-memory-prompt',  spId: 'slcp-sp-memory-prompt',  type: 'textarea', updCtx: true,
      fromSetting: s => s.memoryManagePrompt || DEFAULT_MEMORY_PROMPT,
      toVal: v => v.trim() === DEFAULT_MEMORY_PROMPT.trim() ? '' : v },

    // ── Tools ─────────────────────────────────────────────────────────────────
    { key: 'toolsEnabled', stId: 'slcp-tools-enabled', spId: 'slcp-sp-tools-enabled', type: 'checkbox', updCtx: true },

    // ── Misc ──────────────────────────────────────────────────────────────────
    { key: 'pickerPreviewLines',     stId: 'slcp-picker-lines',      spId: 'slcp-sp-picker-lines',      type: 'input', toVal: v => parseInt(v) || 1 },
    { key: 'pickerPreviewLastLines', stId: 'slcp-picker-last-lines', spId: 'slcp-sp-picker-last-lines', type: 'input', toVal: v => parseInt(v) || 0 },
    { key: 'imageAnalysisMode',      stId: 'slcp-image-mode',        spId: 'slcp-sp-image-mode',        type: 'select' },
];

// charEditFields
const _CE_FIELDS_DEF = [
    { fk: 'creator_notes', stId: 'slcp-ce-creator-notes', spId: 'slcp-sp-ce-creator-notes', ovId: 'slcp-sp-ov-ce-creator-notes' },
    { fk: 'tags',                      stId: 'slcp-ce-tags',           spId: 'slcp-sp-ce-tags',           ovId: 'slcp-sp-ov-ce-tags' },
    { fk: 'description',               stId: 'slcp-ce-description',    spId: 'slcp-sp-ce-description',    ovId: 'slcp-sp-ov-ce-description' },
    { fk: 'personality',               stId: 'slcp-ce-personality',    spId: 'slcp-sp-ce-personality',    ovId: 'slcp-sp-ov-ce-personality' },
    { fk: 'scenario',                  stId: 'slcp-ce-scenario',       spId: 'slcp-sp-ce-scenario',       ovId: 'slcp-sp-ov-ce-scenario' },
    { fk: 'first_mes',                 stId: 'slcp-ce-first-mes',      spId: 'slcp-sp-ce-first-mes',      ovId: 'slcp-sp-ov-ce-first-mes' },
    { fk: 'mes_example',               stId: 'slcp-ce-mes-example',    spId: 'slcp-sp-ce-mes-example',    ovId: 'slcp-sp-ov-ce-mes-example' },
    { fk: 'authors_note',              stId: 'slcp-ce-authors-note',   spId: 'slcp-sp-ce-authors-note',   ovId: 'slcp-sp-ov-ce-authors-note' },
    { fk: 'system_prompt',             stId: 'slcp-ce-system-prompt',  spId: 'slcp-sp-ce-system-prompt',  ovId: 'slcp-sp-ov-ce-system-prompt' },
    { fk: 'post_history_instructions', stId: 'slcp-ce-post-history',   spId: 'slcp-sp-ce-post-history',   ovId: 'slcp-sp-ov-ce-post-history' },
    { fk: 'alternate_greetings',       stId: 'slcp-ce-alt-greetings',  spId: 'slcp-sp-ce-alt-greetings',  ovId: 'slcp-sp-ov-ce-alt-greetings', altGreetingPicker: true },
];

// Acknowledgement overrides stay explicit until the user clears them, even when they match global settings.
const _EXPLICIT_OVERRIDE_KEYS = new Set([
    'contextAcknowledgementEnabled', 'contextAcknowledgementText',
    'systemPrompt', 'charEditPrompt', 'lorebookManagePrompt', 'chatEditPrompt', 'promptProposalGuidance',
]);

// Mapping override keys to elements (for the override reset button)
const _OV_EL_MAP = {
    contextDepth: ['slcp-sp-ov-depth-slider', 'slcp-sp-ov-depth-val'],
    contextAcknowledgementEnabled: ['slcp-sp-ov-context-ack-enabled'],
    contextAcknowledgementText: ['slcp-sp-ov-context-ack-text'],
    maxTokens: ['slcp-sp-ov-max-tokens'],           localHistoryLimit: ['slcp-sp-ov-history-limit'],
    reasoningTrimStrings: ['slcp-sp-ov-reasoning-trim'], systemPrompt: ['slcp-sp-ov-sysprompt'],
    connectionSource: ['slcp-sp-ov-conn-source'],   customUrl: ['slcp-sp-ov-custom-url'],
    customKey: ['slcp-sp-ov-custom-key'],           customModel: ['slcp-sp-ov-custom-model'],
    connectionProfileId: ['slcp-sp-ov-conn-profile'],
    includeUserPersonality: ['slcp-sp-ov-include-persona'],
    includeAlternateSwipes: ['slcp-sp-ov-include-alt-swipes'], applyRegexToContext: ['slcp-sp-ov-apply-regex'],
    charEditAIEnabled: ['slcp-sp-ov-char-edit-enabled'], charEditPrompt: ['slcp-sp-ov-char-edit-prompt'],
    lorebookAIManageEnabled: ['slcp-sp-ov-lb-ai-enabled'], lorebookManagePrompt: ['slcp-sp-ov-lb-manage-prompt'],
    lorebookAutoKeyword: ['slcp-sp-ov-lb-auto-kw'], chatEditAIEnabled: ['slcp-sp-ov-chat-edit-enabled'],
    chatEditPrompt: ['slcp-sp-ov-chat-edit-prompt'],
    includeSystemPrompt: ['slcp-sp-ov-import-default'],
    nativePromptProposals: ['slcp-sp-ov-native-proposals'],
    promptProposalGuidance: ['slcp-sp-ov-proposal-guidance'],
    charField_creator_notes: ['slcp-sp-ov-ce-creator-notes'],
    charField_tags: ['slcp-sp-ov-ce-tags'],                 charField_description: ['slcp-sp-ov-ce-description'],
    charField_personality: ['slcp-sp-ov-ce-personality'],   charField_scenario: ['slcp-sp-ov-ce-scenario'],
    charField_first_mes: ['slcp-sp-ov-ce-first-mes'],       charField_mes_example: ['slcp-sp-ov-ce-mes-example'],
    charField_authors_note: ['slcp-sp-ov-ce-authors-note'], charField_system_prompt: ['slcp-sp-ov-ce-system-prompt'],
    charField_post_history_instructions: ['slcp-sp-ov-ce-post-history'],
    charField_alternate_greetings: ['slcp-sp-ov-ce-alt-greetings'],
    forceStreaming: [],
};

// Profile keys
const _PROFILE_KEYS = [
    ..._SETTINGS_DEF.filter(d => d.profileKey).map(d => d.key),
    'includeAuthorsNote', 'includeCharacterCard', 'stPromptControls'
];

// ─── Configuration Profiles ───────────────────────────────────────────────────

let _profileSnapshot = null;

export function _takeProfileSnapshot() {
    const s = getSettings();
    _profileSnapshot = {};
    for (const k of _PROFILE_KEYS) _profileSnapshot[k] = JSON.stringify(s[k]);
    _profileSnapshot._charEditFields = JSON.stringify(s.charEditFields || {});
}

export function isConfigProfileDirty() {
    if (!_profileSnapshot) return false;
    const s = getSettings();
    for (const k of _PROFILE_KEYS) { if (JSON.stringify(s[k]) !== _profileSnapshot[k]) return true; }
    if (JSON.stringify(s.charEditFields || {}) !== _profileSnapshot._charEditFields) return true;
    return false;
}

export function _markDirty(type) {
    if (type === 'config') state.configDirty = isConfigProfileDirty();
    if (type === 'theme') state.themeDirty = isThemeDirty();
    _updateDirtyDots();
}

export function _clearDirty(type) {
    if (type === 'config') { state.configDirty = false; _takeProfileSnapshot(); }
    if (type === 'theme') state.themeDirty = false;
    _updateDirtyDots();
}

export function _updateDirtyDots() {
    const dot = '<span class="slcp-save-dirty-dot"></span>';
    ['slcp-profile-save', 'slcp-sp-profile-save'].forEach(id => {
        const btn = document.getElementById(id); if (!btn) return;
        btn.querySelectorAll('.slcp-save-dirty-dot').forEach(d => d.remove());
        if (state.configDirty) btn.insertAdjacentHTML('beforeend', dot);
    });
    document.querySelectorAll('#slcp-theme-save').forEach(btn => {
        btn.querySelectorAll('.slcp-save-dirty-dot').forEach(d => d.remove());
        if (state.themeDirty) btn.insertAdjacentHTML('beforeend', dot);
    });
}

export function saveProfile(name) {
    const s = getSettings(); const p = {};
    for (const k of _PROFILE_KEYS) p[k] = k === 'stPromptControls' ? structuredClone(s[k]) : s[k];
    p.charEditFields = JSON.parse(JSON.stringify(s.charEditFields || {}));
    s.profiles[name] = p; s.activeProfile = name; saveSettings();
}

export function loadProfile(name) {
    const s = getSettings(); const p = s.profiles[name]; if (!p) return;
    for (const k of _PROFILE_KEYS) {
        if (k === 'stPromptControls') s[k] = structuredClone(p[k] || {});
        else if (p[k] !== undefined) s[k] = p[k];
    }
    if (p.charEditFields) s.charEditFields = JSON.parse(JSON.stringify(p.charEditFields));
    s.activeProfile = name; saveSettings();
    if (typeof updateSettingsUI === 'function') updateSettingsUI();
    _takeProfileSnapshot(); state.configDirty = false; _updateDirtyDots();
    _pruneMatchingOverrides();
    _resetOvElToEffective('contextAcknowledgementEnabled');
    _resetOvElToEffective('contextAcknowledgementText');
}

export function deleteProfile(name) {
    const s = getSettings(); delete s.profiles[name];
    if (s.activeProfile === name) s.activeProfile = '';
    for (const k in s.profileBindings) { if (s.profileBindings[k] === name) delete s.profileBindings[k]; }
    saveSettings();
}

export function refreshProfilesDropdown() {
    const sel = document.getElementById('slcp-profile-select'); if (!sel) return;
    const s = getSettings();
    sel.innerHTML = ''; let hasActive = false;
    const current = document.createElement('option'); current.value = ''; current.textContent = t('Current configuration'); sel.appendChild(current);
    for (const name of Object.keys(s.profiles)) {
        const opt = document.createElement('option'); opt.value = name; opt.textContent = name;
        if (name === s.activeProfile) { opt.selected = true; hasActive = true; }
        sel.appendChild(opt);
    }
    if (!hasActive) sel.value = '';
    updateBindingSection();
}

export function updateBindingSection() {
    const sel = document.getElementById('slcp-profile-select');
    const section = document.getElementById('slcp-binding-section');
    if (!section) return;
    section.style.display = sel?.value ? '' : 'none'; if (!sel?.value) return;
    const s = getSettings(); const { charId, chatId } = getBindingKey();
    document.getElementById('slcp-bind-char')?.classList.toggle('active', s.profileBindings[`char_${charId}`] === sel.value);
    document.getElementById('slcp-bind-chat')?.classList.toggle('active', s.profileBindings[`chat_${charId}_${chatId}`] === sel.value);
}

export function autoLoadBoundProfile() {
    const s = getSettings(); const { charId, chatId } = getBindingKey();
    const name = s.profileBindings[`chat_${charId}_${chatId}`] || s.profileBindings[`char_${charId}`];
    if (name && s.profiles[name]) { if (s.activeProfile === name && !isConfigProfileDirty()) return; loadProfile(name); const sel = document.getElementById('slcp-profile-select'); if (sel) sel.value = name; }
    else if (name && !s.profiles[name]) _dbgAdd('PROFILE_LOAD_BINDING_MISSING', { name });
}

export async function updateProfilesList() {
    const profSel = document.getElementById('slcp-conn-profile'); if (!profSel) return;
    const ctx = SillyTavern.getContext(); const s = getSettings(); let currentVal = s.connectionProfileId || '';
    let service = ctx.ConnectionManagerRequestService, profiles = [];
    try { profiles = service?.getSupportedProfiles?.() ?? ctx.extensionSettings?.connectionManager?.profiles ?? []; }
    catch { service = null; }
    if (service?.handleDropdown && (!currentVal || profiles.some(p => p.id === currentVal))) { service.handleDropdown(profSel); if (currentVal && Array.from(profSel.options).some(o => o.value === currentVal)) profSel.value = currentVal; return; }
    profSel.innerHTML = '<option value="">-- Select Profile --</option>';
    if (currentVal && !profiles.some(p => p.id === currentVal)) { const o = document.createElement('option'); o.value = currentVal; o.textContent = 'Unavailable profile · select another'; profSel.append(o); }
    profiles.forEach(p => { const o = document.createElement('option'); o.value = p.id; o.textContent = p.name; profSel.appendChild(o); });
    if (Array.from(profSel.options).some(o => o.value === currentVal)) profSel.value = currentVal;
}

export async function updateSPConnProfileList() {
    const selIds = ['slcp-sp-conn-profile', 'slcp-sp-ov-conn-profile'];
    const s = getSettings(); const eff = getEffectiveSettings();
    const ctx = SillyTavern.getContext(); const service = ctx.ConnectionManagerRequestService;
    let profiles = [];
    try { profiles = service?.getSupportedProfiles?.() ?? ctx.extensionSettings?.connectionManager?.profiles ?? []; } catch {}
    selIds.forEach(sid => {
        const sel = document.getElementById(sid); if (!sel) return;
        const isOv = sid === 'slcp-sp-ov-conn-profile';
        let targetVal = isOv ? (eff.connectionProfileId || '') : (s.connectionProfileId || '');
        sel.innerHTML = '<option value="">-- Select Profile --</option>';
        if (targetVal && !profiles.some(p => p.id === targetVal)) { const o = document.createElement('option'); o.value = targetVal; o.textContent = 'Unavailable profile · select another'; sel.append(o); }
        profiles.forEach(p => { const o = document.createElement('option'); o.value = p.id; o.textContent = p.name; sel.appendChild(o); });
        if (Array.from(sel.options).some(o => o.value === targetVal)) sel.value = targetVal;
    });
}

export function refreshSPProfilesDropdown() {
    const sel = document.getElementById('slcp-sp-profile-select'); if (!sel) return;
    const s = getSettings();
    sel.innerHTML = '';
    const current = document.createElement('option'); current.value = ''; current.textContent = t('Current configuration'); sel.appendChild(current);
    for (const name of Object.keys(s.profiles)) {
        const opt = document.createElement('option'); opt.value = name; opt.textContent = name;
        if (name === s.activeProfile) opt.selected = true;
        sel.appendChild(opt);
    }
    updateSPBindingSection();
}

export function updateSPBindingSection() {
    const sel = document.getElementById('slcp-sp-profile-select');
    const section = document.getElementById('slcp-sp-binding-section');
    if (!section) return;
    section.style.display = sel?.value ? '' : 'none'; if (!sel?.value) return;
    const s = getSettings(); const { charId, chatId } = getBindingKey();
    document.getElementById('slcp-sp-bind-char')?.classList.toggle('active', s.profileBindings[`char_${charId}`] === sel.value);
    document.getElementById('slcp-sp-bind-chat')?.classList.toggle('active', s.profileBindings[`chat_${charId}_${chatId}`] === sel.value);
}

// ─── Theme Editor ─────────────────────────────────────────────────────────────

const _COLOR_KEYS = new Set(['bg','text','textMuted','accent','accentDim','accentBg','headerBg','toolbarBg','msgUserBg','msgAiBg','inputBg','codeBg','danger','success']);

export function isThemeDirty() {
    const s = getSettings(); const current = s.customTheme || {};
    if (s.activeThemeProfile && s.savedThemes[s.activeThemeProfile]) {
        const saved = s.savedThemes[s.activeThemeProfile];
        return THEME_VAR_DEFS.some(def => (current[def.key] || '') !== (saved[def.key] || ''));
    }
    for (const preset of Object.values(THEME_PRESETS)) {
        if (THEME_VAR_DEFS.every(def => (current[def.key] || '') === (preset[def.key] || ''))) return false;
    }
    return true;
}

export function buildThemeEditor(containerOverride) {
    const container = containerOverride || document.getElementById('slcp-sp-theme-section'); if (!container) return;
    container.replaceChildren();
    const s = getSettings();
    if (s.slothThemeSync !== false) {
        const info = el('p', t('Using the current SillyTavern theme. Turn off theme sync to edit a separate Copilot theme.'), 'slcp-native-theme-note');
        container.append(info);
        return;
    }
    const profileRow = document.createElement('div'); profileRow.className = 'slcp-profile-bar'; profileRow.style.marginBottom = '12px';
    profileRow.innerHTML = `
        <select id="slcp-theme-profile-select"></select>
        <button class="slcp-profile-icon-btn" id="slcp-theme-save" title="Save current theme"><i class="fa-solid fa-floppy-disk"></i></button>
        <button class="slcp-profile-icon-btn" id="slcp-theme-create" title="Create new theme"><i class="fa-solid fa-plus"></i></button>
        <button class="slcp-profile-icon-btn" id="slcp-theme-duplicate" title="Duplicate theme"><i class="fa-solid fa-copy"></i></button>
        <button class="slcp-profile-icon-btn" id="slcp-theme-rename" title="Rename theme"><i class="fa-solid fa-pen"></i></button>
        <button class="slcp-profile-icon-btn danger" id="slcp-theme-delete" title="Delete theme"><i class="fa-solid fa-trash"></i></button>
        <button class="slcp-profile-icon-btn" id="slcp-theme-export" title="Export theme"><i class="fa-solid fa-file-export"></i></button>
        <button class="slcp-profile-icon-btn" id="slcp-theme-import" title="Import theme"><i class="fa-solid fa-file-import"></i></button>`;
    localizeTemplate(profileRow);
    container.appendChild(profileRow);
    const sel = profileRow.querySelector('#slcp-theme-profile-select');
    const matchKey = Object.keys(THEME_PRESETS).find(k => THEME_VAR_DEFS.every(d => (s.customTheme?.[d.key] || '') === (THEME_PRESETS[k][d.key] || '')));
    const savedName = s.activeThemeProfile && s.savedThemes[s.activeThemeProfile] ? s.activeThemeProfile : '';
    const currentKey = savedName || (matchKey ? '__preset__'+matchKey : '__current__');
    if (currentKey === '__current__') {
        const current = document.createElement('option');
        current.value = '__current__';
        current.textContent = t('Current custom theme');
        sel.append(current);
    }
    const optGrpDefault = document.createElement('optgroup'); optGrpDefault.label = t('Default Presets');
    for (const [key, preset] of Object.entries(THEME_PRESETS)) {
        const opt = document.createElement('option'); opt.value = `__preset__${key}`; opt.textContent = t(preset.label); optGrpDefault.appendChild(opt);
    }
    sel.appendChild(optGrpDefault);
    const userKeys = Object.keys(s.savedThemes);
    if (userKeys.length) {
        const optGrpCustom = document.createElement('optgroup'); optGrpCustom.label = t('Custom Themes');
        for (const name of userKeys) {
            const opt = document.createElement('option'); opt.value = name; opt.textContent = name === savedName && isThemeDirty() ? name+' ('+t('Modified')+')' : name;
            if (name === s.activeThemeProfile) opt.selected = true;
            optGrpCustom.appendChild(opt);
        }
        sel.appendChild(optGrpCustom);
    }
    sel.value = currentKey;
    sel.addEventListener('change', async () => {
        const name = sel.value;
        if (isThemeDirty()) {
            const ok = await showCustomDialog({ type: 'confirm', title: 'Unsaved Changes', message: 'You have unsaved changes. Switch anyway?' });
            if (!ok) { sel.value = currentKey; return; }
        }
        const s2 = getSettings();
        if (name.startsWith('__preset__')) {
            s2.customTheme = { ...THEME_PRESETS[name.replace('__preset__', '')] }; s2.activeThemeProfile = '';
        } else if (s2.savedThemes[name]) {
            s2.customTheme = { ...s2.savedThemes[name] }; s2.activeThemeProfile = name;
        }
        saveSettings(); applyCustomTheme(s2.customTheme); buildThemeEditor(containerOverride);
    });
    profileRow.querySelector('#slcp-theme-save').addEventListener('click', async () => {
        const val = sel.value;
        if (val.startsWith('__preset__') || val === '__current__') {
            const name = await showCustomDialog({ type: 'prompt', title: 'Save as Custom Theme', message: 'Name for your custom theme:', placeholder: 'My Theme' });
            if (!name?.trim()) return;
            const s2 = getSettings(); s2.savedThemes[name.trim()] = { ...s2.customTheme }; s2.activeThemeProfile = name.trim(); saveSettings(); buildThemeEditor(containerOverride); copilotNotice.success(copilotNoticeFormat("Theme \"{0}\" saved", (name.trim())), EXT_DISPLAY); _clearDirty('theme');
        } else if (val) {
            const s2 = getSettings(); s2.savedThemes[val] = { ...s2.customTheme }; saveSettings(); copilotNotice.success(copilotNoticeFormat("Theme \"{0}\" updated", (val)), EXT_DISPLAY); _clearDirty('theme');
        }
    });
    profileRow.querySelector('#slcp-theme-create').addEventListener('click', async () => {
        const name = await showCustomDialog({ type: 'prompt', title: 'New Theme', message: 'Enter name for new theme:', placeholder: 'My New Theme' });
        if (!name?.trim()) return;
        const s2 = getSettings(); s2.savedThemes[name.trim()] = { ...s2.customTheme }; s2.activeThemeProfile = name.trim(); saveSettings(); buildThemeEditor(containerOverride); copilotNotice.success(copilotNoticeFormat("Created theme \"{0}\"", (name.trim())), EXT_DISPLAY);
    });
    profileRow.querySelector('#slcp-theme-duplicate').addEventListener('click', async () => {
        const val = sel.value; if (!val) return;
        const baseTheme = val === '__current__' ? s.customTheme : val.startsWith('__preset__') ? THEME_PRESETS[val.replace('__preset__', '')] : s.savedThemes[val]; if (!baseTheme) return;
        const defaultName = (val === '__current__' ? t('Current custom theme') : val.startsWith('__preset__') ? t(THEME_PRESETS[val.replace('__preset__', '')].label) : val) + ' (Copy)';
        const name = await showCustomDialog({ type: 'prompt', title: 'Duplicate Theme', message: 'Name for the duplicated theme:', defaultValue: defaultName });
        if (!name?.trim()) return;
        const s2 = getSettings(); s2.savedThemes[name.trim()] = JSON.parse(JSON.stringify(baseTheme)); s2.activeThemeProfile = name.trim(); s2.customTheme = { ...s2.savedThemes[name.trim()] };
        saveSettings(); applyCustomTheme(s2.customTheme); buildThemeEditor(containerOverride); copilotNotice.success(copilotNoticeFormat("Theme duplicated as \"{0}\"", (name.trim())), EXT_DISPLAY);
    });
    profileRow.querySelector('#slcp-theme-rename').addEventListener('click', async () => {
        const val = sel.value; if (!val || !getSettings().savedThemes[val]) { copilotNotice.info(t('Select a custom theme to rename.'), EXT_DISPLAY); return; }
        const newName = await showCustomDialog({ type: 'prompt', title: 'Rename Theme', message: 'Enter new name:', defaultValue: val });
        if (!newName?.trim() || newName.trim() === val) return;
        const s2 = getSettings(); s2.savedThemes[newName.trim()] = s2.savedThemes[val]; delete s2.savedThemes[val]; s2.activeThemeProfile = newName.trim(); saveSettings(); buildThemeEditor(containerOverride); copilotNotice.success('Theme renamed.', EXT_DISPLAY);
    });
    profileRow.querySelector('#slcp-theme-delete').addEventListener('click', async () => {
        const val = sel.value; if (!val || !getSettings().savedThemes[val]) { copilotNotice.info(t('Select a custom theme to delete.'), EXT_DISPLAY); return; }
        const ok = await showCustomDialog({ type: 'confirm', title: 'Delete Theme', message: copilotNoticeFormat("Delete \"{0}\"?", (val)) }); if (!ok) return;
        const s2 = getSettings(); delete s2.savedThemes[val]; s2.activeThemeProfile = Object.keys(s2.savedThemes)[0] || '';
        s2.customTheme = s2.activeThemeProfile ? { ...s2.savedThemes[s2.activeThemeProfile] } : { ...THEME_PRESETS.default };
        saveSettings(); applyCustomTheme(s2.customTheme); buildThemeEditor(containerOverride); copilotNotice.success('Deleted.', EXT_DISPLAY);
    });
    profileRow.querySelector('#slcp-theme-export').addEventListener('click', () => {
        const s2 = getSettings(); const val = sel.value;
        const rawName = val.startsWith('__preset__') ? val.replace('__preset__', '') : (val || 'custom');
        const blob = new Blob([JSON.stringify({ name: rawName, version: 1, theme: s2.customTheme }, null, 2)], { type: 'application/json' });
        const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = `st-copilot-theme-${rawName.replace(/[^a-z0-9]/gi, '_')}.json`; a.click(); URL.revokeObjectURL(a.href);
    });
    profileRow.querySelector('#slcp-theme-import').addEventListener('click', () => {
        const inp = document.createElement('input'); inp.type = 'file'; inp.accept = '.json';
        inp.onchange = async () => {
            const file = inp.files?.[0]; if (!file) return;
            try {
                const data = JSON.parse(await file.text()); const imported = data.theme || data;
                if (typeof imported !== 'object' || Array.isArray(imported)) throw new Error('Invalid format');
                const themeName = (data.name && typeof data.name === 'string') ? data.name : file.name.replace(/\.json$/i, '');
                const s2 = getSettings(); s2.savedThemes[themeName] = { ...THEME_PRESETS.default, ...imported }; s2.activeThemeProfile = themeName; s2.customTheme = { ...s2.savedThemes[themeName] };
                saveSettings(); applyCustomTheme(s2.customTheme); buildThemeEditor(containerOverride); copilotNotice.success(copilotNoticeFormat("Theme \"{0}\" imported.", (escHtml(themeName))), EXT_DISPLAY);
            } catch (e) { copilotNotice.error('Invalid theme file.', EXT_DISPLAY); }
        };
        inp.click();
    });
    const grid = document.createElement('div'); grid.className = 'slcp-theme-var-grid';
    const details = document.createElement('details'); details.className = 'slcp-sloth-detail slcp-theme-detail';
    details.append(el('summary', t('More color settings')));
    const extraGrid = el('div', null, 'slcp-theme-var-grid');
    details.append(extraGrid);
    const advanced = document.createElement('details'); advanced.className = 'slcp-sloth-detail slcp-theme-detail';
    advanced.append(el('summary', t('Font and window style')));
    const advancedGrid = el('div', null, 'slcp-theme-var-grid');
    advanced.append(advancedGrid);
    const coreColors = new Set(['bg','text','textMuted','accent','headerBg','msgUserBg','msgAiBg','inputBg']);
    for (const def of THEME_VAR_DEFS) {
        const item = document.createElement('div'); item.className = 'slcp-theme-var-item';
        const label = document.createElement('div'); label.className = 'slcp-theme-var-label'; label.textContent = t(def.label);
        const wrap = document.createElement('div'); wrap.className = 'slcp-theme-var-wrap';
        const isColorKey = _COLOR_KEYS.has(def.key); const isFontKey = def.key === 'font' || def.key === 'fontSize';
        const preview = document.createElement('button'); preview.type = 'button'; preview.className = 'slcp-theme-var-preview'; preview.setAttribute('aria-label', t(def.label)+' '+t('Choose color'));
        let curVal = s.customTheme?.[def.key] ?? '';
        if (def.key === 'fontSize' && /^\d+$/.test(curVal)) curVal += 'px';
        if (isColorKey) { preview.style.background = curVal; preview.style.display = curVal ? '' : 'none'; preview.classList.add('slcp-color-clickable'); }
        else { preview.style.display = 'none'; }
        const input = document.createElement('input'); input.type = 'text'; input.className = 'slcp-theme-var-input'; input.value = curVal; input.placeholder = def.hint; input.dataset.key = def.key;
        input.setAttribute('aria-label', t(def.label));
        const getDefaultVal = () => {
            const ss = getSettings();
            if (ss.activeThemeProfile && ss.savedThemes?.[ss.activeThemeProfile]) return ss.savedThemes[ss.activeThemeProfile][def.key] ?? '';
            const selEl = container.querySelector('#slcp-theme-profile-select'); const selVal = selEl?.value || '';
            if (selVal.startsWith('__preset__')) return (THEME_PRESETS[selVal.replace('__preset__', '')] || THEME_PRESETS.default)[def.key] ?? '';
            const original = Object.values(THEME_PRESETS).find(p => p.label === ss.customTheme?.label) || THEME_PRESETS.default;
            return original[def.key] ?? '';
        };
        const resetBtn = document.createElement('button'); resetBtn.className = 'slcp-theme-var-reset'; resetBtn.title = t('Reset to profile default'); resetBtn.textContent = '↺';
        const updateResetState = val => { resetBtn.disabled = !val || val === getDefaultVal(); };
        updateResetState(curVal);
        const applyVal = (raw) => {
            const val = raw.trim();
            const s2 = getSettings();
            if ((s2.customTheme?.[def.key] || '') === val) { input.removeAttribute('aria-invalid'); return; }
            const property = { blur:'backdrop-filter', border:'border', radius:'border-radius', shadow:'box-shadow', font:'font-family', fontSize:'font-size' }[def.key] || 'color';
            const cssValue = def.key === 'fontSize' && /^\d+$/.test(val) ? val+'px' : val;
            if (val && !CSS.supports(property, cssValue)) {
                input.setAttribute('aria-invalid','true');
                return;
            }
            input.removeAttribute('aria-invalid');
            s2.customTheme[def.key] = val;
            input.value = val;
            applyCustomTheme(s2.customTheme);
            if (isColorKey) { preview.style.background = val; preview.style.display = val ? '' : 'none'; }
            updateResetState(val);
            saveSettings();
            _markDirty('theme');
            const builtIn = sel.value.startsWith('__preset__') ? sel.selectedOptions[0] : null;
            if (builtIn) builtIn.textContent = t(THEME_PRESETS[sel.value.slice(10)].label) + (isThemeDirty() ? ' ('+t('Modified')+')' : '');
            else if (sel.value !== '__current__' && s2.savedThemes[sel.value]) sel.selectedOptions[0].textContent = sel.value + (isThemeDirty() ? ' ('+t('Modified')+')' : '');
        };
        input.addEventListener('change', () => applyVal(input.value));
        resetBtn.addEventListener('click', () => applyVal(getDefaultVal() || ''));
        if (isColorKey) preview.addEventListener('click', () => showColorPicker(preview, input.value || '#7c6dfa', applyVal));
        wrap.appendChild(preview); wrap.appendChild(input); wrap.appendChild(resetBtn);
        item.appendChild(label); item.appendChild(wrap);
        (coreColors.has(def.key) ? grid : isColorKey ? extraGrid : advancedGrid).appendChild(item);
    }
    container.append(grid, details, advanced);
}

// ─── Settings Engine ──────────────────────────────────────────────────────────

function _applyConnectionSourceVisibility(val) {
    [['slcp-profile-group', 'slcp-custom-profile-group'],
     ['slcp-sp-global-profile-group', 'slcp-sp-custom-profile-group']].forEach(([pId, cId]) => {
        const pEl = document.getElementById(pId); const cEl = document.getElementById(cId);
        if (pEl) pEl.style.display = val === 'profile' ? '' : 'none';
        if (cEl) cEl.style.display = val === 'custom' ? '' : 'none';
    });
    if (val === 'profile') updateSPConnProfileList();
}

function _pruneMatchingOverrides() {
    const s = getSettings(); const bucket = getChatBucket(); let changed = false;

    if (bucket && bucket.sessions) {
        bucket.sessions.forEach(sess => {
            if (!sess.overrides) return;
            for (const key of Object.keys(sess.overrides)) {
                if (_EXPLICIT_OVERRIDE_KEYS.has(key) || key === 'stPromptControls' || key === 'includeSystemPrompt') continue;
                const globalVal = key.startsWith('charField_') ? (s.charEditFields || {})[key.replace('charField_', '')] !== false : s[key];
                const isEqual = typeof globalVal === 'boolean' ? sess.overrides[key] === globalVal : String(sess.overrides[key]) === String(globalVal);
                if (isEqual) { delete sess.overrides[key]; changed = true; }
            }
        });
        if (changed) { saveSessionsToMetadata(); updateSessionOverrideIndicator(); }
    }

    let charChanged = false;
    if (s.charMgrFieldOverrides) {
        for (const charId of Object.keys(s.charMgrFieldOverrides)) {
            const ovs = s.charMgrFieldOverrides[charId];
            for (const key of Object.keys(ovs)) {
                const globalVal = (s.charEditFields || {})[key] !== false;
                if (ovs[key] === globalVal) {
                    delete ovs[key];
                    charChanged = true;
                }
            }
            if (Object.keys(ovs).length === 0) {
                delete s.charMgrFieldOverrides[charId];
            }
        }
    }
    if (charChanged) saveSettings();

    document.querySelectorAll('.slcp-char-ov-row').forEach(row => {
        if (typeof row._refreshOverride === 'function') row._refreshOverride();
    });
}

function _readFromSettings(def) {
    const s = getSettings();
    return def.fromSetting ? def.fromSetting(s) : s[def.key];
}

function _writeToEl(el, def, val) {
    if (!el) return;
    if (def.type === 'checkbox') el.checked = !!val;
    else el.value = val ?? '';
}

function _bindSetting(def) {
    const stEl = def.stId ? document.getElementById(def.stId) : null;
    const spEl = def.spId ? document.getElementById(def.spId) : null;
    if (!stEl && !spEl) return;

    const apply = raw => {
        const val = def.toVal ? def.toVal(raw) : raw;
        getSettings()[def.key] = val; saveSettings();
        _markDirty('config'); _pruneMatchingOverrides();
        if (def.onChange) def.onChange(val, getSettings());
        if (def.updCtx) import('./ui-chat.js').then(m => m.updateMsgCount(getCurrentSession()));
        if (['includeSystemPrompt','nativePromptProposals','promptProposalGuidance'].includes(def.key)) import('./ui-prompt-manager.js').then(m => m.refreshPromptManager());
    };

    if (def.type === 'slider') {
        const setDisplayVal = (valId, v) => { const el = document.getElementById(valId); if (el) el.textContent = def.valFmt ? def.valFmt(v) : String(v); };
        stEl?.addEventListener('input', () => setDisplayVal(def.stValId, stEl.value));
        spEl?.addEventListener('input', () => setDisplayVal(def.spValId, spEl.value));
        stEl?.addEventListener('change', () => {
            const v = def.toVal ? def.toVal(stEl.value) : stEl.value;
            _writeToEl(spEl, def, v); setDisplayVal(def.stValId, v); setDisplayVal(def.spValId, v); apply(stEl.value);
        });
        spEl?.addEventListener('change', () => {
            const v = def.toVal ? def.toVal(spEl.value) : spEl.value;
            _writeToEl(stEl, def, v); setDisplayVal(def.stValId, v); setDisplayVal(def.spValId, v); apply(spEl.value);
        });
    } else {
        const ev = (def.type === 'input' || def.type === 'textarea') ? 'input' : 'change';
        stEl?.addEventListener(ev, () => { const raw = def.type === 'checkbox' ? stEl.checked : stEl.value; _writeToEl(spEl, def, raw); apply(raw); });
        spEl?.addEventListener(ev, () => { const raw = def.type === 'checkbox' ? spEl.checked : spEl.value; _writeToEl(stEl, def, raw); apply(raw); });
    }
}

function _bindCeField(ceDef) {
    const stEl = document.getElementById(ceDef.stId);
    const spEl = document.getElementById(ceDef.spId);
    const apply = val => {
        const s = getSettings(); if (!s.charEditFields) s.charEditFields = {};
        s.charEditFields[ceDef.fk] = val; saveSettings(); _markDirty('config'); _pruneMatchingOverrides();
        import('./ui-chat.js').then(m => m.updateMsgCount(getCurrentSession()));
        if (ceDef.altGreetingPicker) {
            ['slcp-ce-alt-greetings-picker', 'slcp-sp-ce-alt-greetings-picker'].forEach(id => { const el = document.getElementById(id); if (el) el.style.display = val ? '' : 'none'; });
            import('../features/feature-character-ui.js').then(m => m.refreshAltGreetingsPickers());
        }
    };
    stEl?.addEventListener('change', () => { if (spEl) spEl.checked = stEl.checked; apply(stEl.checked); });
    spEl?.addEventListener('change', () => { if (stEl) stEl.checked = spEl.checked; apply(spEl.checked); });
}

function _bindAllSettings() {
    _SETTINGS_DEF.forEach(_bindSetting);
    _CE_FIELDS_DEF.forEach(_bindCeField);
}

function _syncOvToGlobal(key, newVal) {
    const s = getSettings();
    const globalVal = key.startsWith('charField_') ? (s.charEditFields || {})[key.replace('charField_', '')] !== false : s[key];
    const matchesGlobal = typeof globalVal === 'boolean' ? newVal === globalVal : String(newVal) === String(globalVal);
    const inheritsGlobal = !_EXPLICIT_OVERRIDE_KEYS.has(key) && matchesGlobal;
    setSessionOverride(key, inheritsGlobal ? undefined : newVal);
    updateSPOverrideIndicators();
    import('./ui-chat.js').then(m => m.updateMsgCount(getCurrentSession()));
}

function _resetOvElToEffective(key) {
    const eff = getEffectiveSettings();
    (_OV_EL_MAP[key] || []).forEach(id => {
        const el = document.getElementById(id); if (!el) return;
        if (id.endsWith('-depth-val') || (id.endsWith('-val') && !id.endsWith('slider'))) {
            el.textContent = eff.contextDepth ?? 15; return;
        }
        if (el.type === 'checkbox') {
            el.checked = key.startsWith('charField_') ? (getSettings().charEditFields || {})[key.replace('charField_', '')] !== false : !!eff[key];
        } else if (el.type === 'range') {
            el.value = eff[key] ?? 15;
        } else if (key === 'promptProposalGuidance') {
            el.value = '';
        } else {
            el.value = eff[key] ?? '';
        }
    });
    if (key === 'includeSystemPrompt' || key === 'nativePromptProposals') {
        import('./ui-prompt-manager.js').then(m => m.refreshPromptManager?.());
    }
    if (key === 'connectionSource') {
        const val = eff.connectionSource ?? 'default';
        const pg = document.getElementById('slcp-sp-ov-profile-group'); const cg = document.getElementById('slcp-sp-ov-custom-profile-group');
        if (pg) pg.style.display = val === 'profile' ? '' : 'none';
        if (cg) cg.style.display = val === 'custom' ? '' : 'none';
    }
    if (key === 'forceStreaming') {
        const val = eff.forceStreaming === true ? 'on' : (eff.forceStreaming === false ? 'auto' : (eff.forceStreaming || 'auto'));
        document.querySelectorAll('.slcp-ov-stream-btn').forEach(b => {
            const active = b.dataset.stream === val; b.classList.toggle('active', active);
            b.style.color = active ? 'var(--slcp-accent)' : ''; b.style.borderColor = active ? 'var(--slcp-accent-dim)' : ''; b.style.background = active ? 'var(--slcp-accent-bg)' : '';
        });
    }
}

// ─── UI Sync ──────────────────────────────────────────────────────────────────

export function syncOverlayUI(key, val) {
    const def = _SETTINGS_DEF.find(d => d.key === key);
    if (def?.spId) {
        _writeToEl(document.getElementById(def.spId), def, val);
        if (def.type === 'slider' && def.spValId) { const el = document.getElementById(def.spValId); if (el) el.textContent = def.valFmt ? def.valFmt(val) : String(val ?? ''); }
    }
    if (key === 'forceStreaming') {
        const sv = val === true ? 'on' : (val === false ? 'auto' : (val || 'auto'));
        document.querySelectorAll('.slcp-stream-btn:not(.slcp-ov-stream-btn)').forEach(b => b.classList.toggle('active', b.dataset.stream === sv));
        if (!('forceStreaming' in getSessionOverrides())) document.querySelectorAll('.slcp-ov-stream-btn').forEach(b => b.classList.toggle('active', b.dataset.stream === sv));
        return;
    }
    if (key === 'connectionSource') { _applyConnectionSourceVisibility(val); return; }
    if (key === 'contextDepth') { const dv = document.getElementById('slcp-sp-depth-val'); if (dv) dv.textContent = val ?? 15; }
    if (key in getSessionOverrides()) return;
    if (key.startsWith('charField_')) {
        const ceDef = _CE_FIELDS_DEF.find(d => d.fk === key.replace('charField_', ''));
        if (ceDef) { const el = document.getElementById(ceDef.ovId); if (el) el.checked = !!val; }
        return;
    }
    if (_OV_EL_MAP[key]) _resetOvElToEffective(key);
}

export function updateSettingsUI() {
    const s = getSettings();
    for (const def of _SETTINGS_DEF) {
        const val = _readFromSettings(def);
        if (def.stId) _writeToEl(document.getElementById(def.stId), def, val);
        if (def.spId) _writeToEl(document.getElementById(def.spId), def, val);
        if (def.type === 'slider') {
            const fmt = def.valFmt ? def.valFmt(val) : String(val ?? '');
            [def.stValId, def.spValId].forEach(id => { if (!id) return; const el = document.getElementById(id); if (el) el.textContent = fmt; });
        }
    }
    for (const ceDef of _CE_FIELDS_DEF) {
        const val = (s.charEditFields || {})[ceDef.fk] !== false;
        if (ceDef.stId) { const el = document.getElementById(ceDef.stId); if (el) el.checked = val; }
        if (ceDef.spId) { const el = document.getElementById(ceDef.spId); if (el) el.checked = val; }
    }
    const fsVal = s.forceStreaming === true ? 'on' : (s.forceStreaming === false ? 'auto' : (s.forceStreaming || 'auto'));
    document.querySelectorAll('#slcp-st-stream-auto, #slcp-st-stream-on, #slcp-st-stream-off').forEach(b => {
        const active = b.dataset.stream === fsVal; b.classList.toggle('active', active);
        b.style.color = active ? 'var(--SmartThemeQuoteColor,#a99bfb)' : ''; b.style.borderColor = active ? 'rgba(124,109,250,0.5)' : ''; b.style.background = active ? 'rgba(124,109,250,0.12)' : '';
    });
    _applyConnectionSourceVisibility(s.connectionSource ?? 'default');
    const agPicker = document.getElementById('slcp-ce-alt-greetings-picker');
    if (agPicker) agPicker.style.display = s.charEditFields?.alternate_greetings ? '' : 'none';
    refreshSPProfilesDropdown();
    import('../features/feature-character-ui.js').then(m => m.refreshAltGreetingsPickers());
}

export function syncSPFromSettings() {
    const s = getSettings(); const ov = getSessionOverrides(); const eff = getEffectiveSettings();
    import('./ui-chat.js').then(m => { if (m.updateDepthSlidersMax) m.updateDepthSlidersMax(); });

    for (const def of _SETTINGS_DEF) {
        if (!def.spId) continue;
        const val = _readFromSettings(def);
        _writeToEl(document.getElementById(def.spId), def, val);
        if (def.type === 'slider' && def.spValId) { const el = document.getElementById(def.spValId); if (el) el.textContent = def.valFmt ? def.valFmt(val) : String(val ?? ''); }
    }
    for (const ceDef of _CE_FIELDS_DEF) {
        const val = (s.charEditFields || {})[ceDef.fk] !== false;
        const el = document.getElementById(ceDef.spId); if (el) el.checked = val;
    }

    const streamVal = s.forceStreaming === true ? 'on' : (s.forceStreaming === false ? 'auto' : (s.forceStreaming || 'auto'));
    document.querySelectorAll('.slcp-stream-btn:not(.slcp-ov-stream-btn)').forEach(b => { b.classList.toggle('active', b.dataset.stream === streamVal); b.style.color = ''; b.style.borderColor = ''; b.style.background = ''; });
    _applyConnectionSourceVisibility(s.connectionSource ?? 'default');
    refreshSPProfilesDropdown(); updateSPConnProfileList();

    // ── Session Override UI ──
    const g  = (id, val) => { const el = document.getElementById(id); if (el) el.value = val ?? ''; };
    const gC = (id, val) => { const el = document.getElementById(id); if (el) el.checked = !!val; };

    const ovDs = document.getElementById('slcp-sp-ov-depth-slider'); const ovDv = document.getElementById('slcp-sp-ov-depth-val');
    if (ovDs) ovDs.value = eff.contextDepth ?? 15; if (ovDv) ovDv.textContent = eff.contextDepth ?? 15;

    g('slcp-sp-ov-conn-source', eff.connectionSource ?? 'default');
    const ovPg = document.getElementById('slcp-sp-ov-profile-group'); const ovCus = document.getElementById('slcp-sp-ov-custom-profile-group');
    if (ovPg) ovPg.style.display = eff.connectionSource === 'profile' ? '' : 'none';
    if (ovCus) ovCus.style.display = eff.connectionSource === 'custom' ? '' : 'none';
    g('slcp-sp-ov-conn-profile', eff.connectionProfileId ?? '');

    const ovi = (id, key) => { const el = document.getElementById(id); if (el) el.value = key in ov ? (ov[key] ?? '') : ''; };
    ovi('slcp-sp-ov-custom-url', 'customUrl'); ovi('slcp-sp-ov-custom-key', 'customKey'); ovi('slcp-sp-ov-custom-model', 'customModel');
    ovi('slcp-sp-ov-max-tokens', 'maxTokens'); ovi('slcp-sp-ov-history-limit', 'localHistoryLimit');
    ovi('slcp-sp-ov-reasoning-trim', 'reasoningTrimStrings'); ovi('slcp-sp-ov-sysprompt', 'systemPrompt');
    ovi('slcp-sp-ov-char-edit-prompt', 'charEditPrompt'); ovi('slcp-sp-ov-lb-manage-prompt', 'lorebookManagePrompt'); ovi('slcp-sp-ov-chat-edit-prompt', 'chatEditPrompt');
    ovi('slcp-sp-ov-proposal-guidance', 'promptProposalGuidance');

    gC('slcp-sp-ov-include-persona', eff.includeUserPersonality);
    gC('slcp-sp-ov-include-alt-swipes', eff.includeAlternateSwipes); gC('slcp-sp-ov-apply-regex', eff.applyRegexToContext);
    gC('slcp-sp-ov-context-ack-enabled', eff.contextAcknowledgementEnabled);
    g('slcp-sp-ov-context-ack-text', eff.contextAcknowledgementText);
    gC('slcp-sp-ov-char-edit-enabled',  'charEditAIEnabled'        in ov ? ov.charEditAIEnabled        : s.charEditAIEnabled);
    gC('slcp-sp-ov-lb-ai-enabled',      'lorebookAIManageEnabled'  in ov ? ov.lorebookAIManageEnabled  : s.lorebookAIManageEnabled);
    gC('slcp-sp-ov-chat-edit-enabled',  'chatEditAIEnabled'        in ov ? ov.chatEditAIEnabled        : s.chatEditAIEnabled);
    gC('slcp-sp-ov-lb-auto-kw',         'lorebookAutoKeyword'      in ov ? ov.lorebookAutoKeyword      : s.lorebookAutoKeyword);
    gC('slcp-sp-ov-import-default',     'includeSystemPrompt'      in ov ? ov.includeSystemPrompt      : s.includeSystemPrompt);
    gC('slcp-sp-ov-native-proposals',   'nativePromptProposals'    in ov ? ov.nativePromptProposals    : s.nativePromptProposals);

    const ovStreamVal = eff.forceStreaming === true ? 'on' : (eff.forceStreaming === false ? 'auto' : (eff.forceStreaming || 'auto'));
    document.querySelectorAll('.slcp-ov-stream-btn').forEach(b => {
        const active = b.dataset.stream === ovStreamVal; b.classList.toggle('active', active);
        b.style.color = active ? 'var(--slcp-accent)' : ''; b.style.borderColor = active ? 'var(--slcp-accent-dim)' : ''; b.style.background = active ? 'var(--slcp-accent-bg)' : '';
    });
    for (const ceDef of _CE_FIELDS_DEF) {
        const ovKey = 'charField_' + ceDef.fk;
        const val = ovKey in ov ? !!ov[ovKey] : (s.charEditFields || {})[ceDef.fk] !== false;
        const el = document.getElementById(ceDef.ovId); if (el) el.checked = val;
    }
    const altGrOvEl = document.getElementById('slcp-sp-ov-ce-alt-greetings');
    if (altGrOvEl) {
        const picker = document.getElementById('slcp-sp-ov-ce-alt-greetings-picker');
        if (picker) picker.style.display = altGrOvEl.checked ? '' : 'none';
        import('../features/feature-character-ui.js').then(m => m.refreshAltGreetingsPickers());
    }
    updateSPOverrideIndicators();
    syncPurposeDependencies();
    buildThemeEditor(document.getElementById('slcp-sp-theme-section'));
    buildBackgroundSettingsUI(document.getElementById('slcp-sp-bg-settings'));
    import('./ui-window.js').then(m => m._setupBgUpload('slcp-sp-bg-upload-btn', 'slcp-sp-bg-url', () => _syncBgToOverlay()));
    import('../features/feature-memory.js').then(m => m.updateMemoryDot());
}

export function updateSPOverrideIndicators() {
    const ov = getSessionOverrides();
    document.querySelectorAll('.slcp-sp-ov-label[data-ovkey]').forEach(l => l.classList.toggle('has-override', l.dataset.ovkey in ov));
    document.querySelectorAll('.slcp-sp-ov-clear[data-ovkey]').forEach(btn => {
        const active = btn.dataset.ovkey in ov; btn.classList.toggle('active', active); btn.disabled = !active;
    });
}

export function updateSessionOverrideIndicator() {
    const has = hasSessionOverrides();
    const dot = document.getElementById('slcp-sp-override-dot'); if (dot) dot.style.display = has ? '' : 'none';
    const gearDot = document.getElementById('slcp-gear-ov-dot'); if (gearDot) gearDot.style.display = has ? '' : 'none';
    document.getElementById('slcp-ext-settings-btn')?.classList.toggle('slcp-has-overrides', has);
    updateSPOverrideIndicators();
    const info = document.getElementById('slcp-sp-footer-info');
    if (info) { const count = Object.keys(getSessionOverrides()).length; info.textContent = count ? t('Session overrides: {count}').replace('{count}',String(count)) : ''; }
    const ov = getSessionOverrides(); const hasDepthOv = 'contextDepth' in ov;
    document.getElementById('slcp-depth-slider')?.classList.toggle('slcp-slider-overridden', hasDepthOv);
    document.getElementById('slcp-depth-val')?.classList.toggle('slcp-depth-val-overridden', hasDepthOv);
}

// ─── Panel Open/Close ─────────────────────────────────────────────────────────

export async function openSettingsPanel(tab = 'global') {
    await import('../index.js').then(m => m.ensureCopilotChat()).catch(() => {});
    const overlay = document.getElementById('slcp-settings-overlay'); if (!overlay) return;
    import('./ui-window.js').then(m => m.applyCustomTheme(getSettings().customTheme || THEME_PRESETS.default));
    syncSPFromSettings(); _updateDirtyDots();
    import('./ui-widgets.js').then(mod => {
        mod.buildSoundSettingsUI(document.getElementById('slcp-sp-sound-settings'));
        buildQPSettingsUI(document.getElementById('slcp-sp-qp-container'));
        mod.buildQPSetManager(document.getElementById('slcp-sp-qp-set-manager'), () => buildQPSettingsUI(document.getElementById('slcp-sp-qp-container')));
        const mkPresetMgr = (containerId, getTextId, dictKey) => mod.buildPromptPresetManager(
            document.getElementById(containerId),
            () => document.getElementById(getTextId)?.value || '',
            text => { const ta = document.getElementById(getTextId); if (ta) { ta.value = text; ta.dispatchEvent(new Event('input', { bubbles: true })); } },
            dictKey
        );
        mkPresetMgr('slcp-sp-prompt-preset-manager',      'slcp-sp-ov-sysprompt',       undefined);
        mkPresetMgr('slcp-sp-ov-char-preset-manager',     'slcp-sp-ov-char-edit-prompt', 'charEditPromptPresets');
        mkPresetMgr('slcp-sp-ov-lb-preset-manager',       'slcp-sp-ov-lb-manage-prompt', 'lbEditPromptPresets');
        mkPresetMgr('slcp-sp-ov-chat-preset-manager',     'slcp-sp-ov-chat-edit-prompt', 'chatEditPromptPresets');
        mkPresetMgr('slcp-sp-ov-prompt-edit-preset-manager', 'slcp-sp-ov-proposal-guidance', 'promptEditPromptPresets');
    }).catch(() => {});
    import('../features/feature-character-ui.js').then(m => m.refreshAltGreetingsPickers());
    overlay.style.display = 'flex'; updateSessionOverrideIndicator();
    bringWindowToFront(overlay);
    import('../features/feature-memory.js').then(m => m.updateMemoryDot());
    selectSettingsTab(tab);
}

let _activeSettingsTab = 'global';
let _searchLazyInitPromise = null;

const _TAB_LABELS = {
    global: 'AI basics',
    appearance: 'Appearance settings',
    prompts: 'Quick Prompts',
    session: 'Current conversation',
    memory: 'Memory',
    tools: 'Tools',
    stats: 'Usage',
    about: 'Manage',
};

let _aboutHydrated = false;
function _hydrateAboutTab() {
    const verEl = document.getElementById('slcp-about-version');
    if (!verEl) return;
    const version = verEl.dataset.slothVersion || CHANGELOG[0]?.version;
    if (version && version !== '?') verEl.textContent = version.startsWith('v') ? version : `v${version}`;
    if (_aboutHydrated) return;
    _aboutHydrated = true;
    document.getElementById('slcp-about-changelog-btn')?.addEventListener('click', () => {
        closeSettingsPanel();
        import('./ui-widgets.js').then(m => m.openChangelog?.());
    });
}

function _clearSearchHighlights(root) {
    for (const mark of root.querySelectorAll('mark.slcp-sp-hl')) {
        const parent = mark.parentNode;
        if (!parent) continue;
        parent.replaceChild(document.createTextNode(mark.textContent || ''), mark);
        parent.normalize();
    }
}

function _highlightMatches(el, tokens) {
    if (!el || !tokens.length) return;
    const escaped = tokens.map(t => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).filter(Boolean);
    if (!escaped.length) return;
    const re = new RegExp('(' + escaped.join('|') + ')', 'gi');
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null);
    const textNodes = [];
    let node;
    while ((node = walker.nextNode())) {
        if (!node.nodeValue || !node.nodeValue.trim()) continue;
        const tag = node.parentElement?.tagName;
        if (tag === 'SCRIPT' || tag === 'STYLE' || tag === 'TEXTAREA' || tag === 'OPTION' || tag === 'MARK') continue;
        if (node.parentElement?.classList?.contains('slcp-sp-search-tab-badge')) continue;
        if (re.test(node.nodeValue)) {
            re.lastIndex = 0;
            textNodes.push(node);
        }
    }
    for (const textNode of textNodes) {
        const text = textNode.nodeValue;
        const frag = document.createDocumentFragment();
        let last = 0;
        re.lastIndex = 0;
        let m;
        while ((m = re.exec(text)) !== null) {
            if (m.index > last) frag.appendChild(document.createTextNode(text.slice(last, m.index)));
            const mark = document.createElement('mark');
            mark.className = 'slcp-sp-hl';
            mark.textContent = m[0];
            frag.appendChild(mark);
            last = m.index + m[0].length;
        }
        if (last < text.length) frag.appendChild(document.createTextNode(text.slice(last)));
        textNode.parentNode?.replaceChild(frag, textNode);
    }
}

function _itemSearchHaystack(el) {
    let text = el.textContent || '';
    if (el.title) text += ' ' + el.title;
    for (const ctrl of el.querySelectorAll('input, textarea, select, button')) {
        if (ctrl.placeholder) text += ' ' + ctrl.placeholder;
        if (ctrl.title) text += ' ' + ctrl.title;
        if (ctrl.getAttribute('aria-label')) text += ' ' + ctrl.getAttribute('aria-label');
    }
    return text.toLocaleLowerCase();
}

function _applySettingsSearch(query) {
    const overlay = document.getElementById('slcp-settings-overlay');
    if (!overlay) return;
    const body = overlay.querySelector('.slcp-sp-body');
    const clearBtn = document.getElementById('slcp-sp-search-clear');
    const rawQ = (query || '').trim();
    const tokens = rawQ.toLocaleLowerCase().split(/\s+/).filter(Boolean);
    if (clearBtn) clearBtn.hidden = !rawQ;

    body?.querySelector('.slcp-sp-search-banner')?.remove();
    body?.querySelector('.slcp-sp-search-empty')?.remove();
    overlay.querySelectorAll('.slcp-sp-search-tab-badge').forEach(b => b.remove());
    overlay.querySelectorAll('.slcp-sp-search-hidden').forEach(el => el.classList.remove('slcp-sp-search-hidden'));
    if (body) _clearSearchHighlights(body);
    overlay.classList.toggle('slcp-sp-searching', tokens.length > 0);
    for (const detail of overlay.querySelectorAll('.slcp-sloth-detail')) {
        if (tokens.length && detail.dataset.searchOpen === undefined) { detail.dataset.searchOpen = String(detail.open); detail.open = true; }
        else if (!tokens.length && detail.dataset.searchOpen !== undefined) { detail.open = detail.dataset.searchOpen === 'true'; delete detail.dataset.searchOpen; }
    }

    const panes = [...overlay.querySelectorAll('.slcp-sp-tab-pane')];
    if (!tokens.length) {
        for (const pane of panes) {
            pane.style.display = pane.id === `slcp-sp-pane-${_activeSettingsTab}` ? '' : 'none';
        }
        return;
    }

    if (!_searchLazyInitPromise) {
        _searchLazyInitPromise = Promise.all([
            import('../features/feature-memory.js').then(m => m.setupMemorySettingsUI?.()).catch(() => {}),
            import('../features/feature-tools-ui.js').then(m => m.setupToolsSettingsUI?.()).catch(() => {}),
        ]).then(() => {
            const currentVal = document.getElementById('slcp-sp-search')?.value || '';
            if (currentVal.trim()) _applySettingsSearch(currentVal);
        });
    }

    const matchesAll = (hay) => tokens.every(t => hay.includes(t));
    let matchedItems = 0;
    let matchedTabs = 0;

    for (const pane of panes) {
        const tabKey = pane.id.replace('slcp-sp-pane-', '');
        const tabLabel = t(_TAB_LABELS[tabKey] || tabKey);
        const tabLabelLower = (tabLabel + ' ' + (_TAB_LABELS[tabKey] || '')).toLocaleLowerCase();
        const groups = [...pane.querySelectorAll(':scope > .slcp-sp-group')];
        if (!groups.length) {
            const hit = matchesAll((pane.textContent || '').toLocaleLowerCase() + ' ' + tabLabelLower);
            pane.style.display = hit ? '' : 'none';
            if (hit) {
                matchedTabs++;
                matchedItems++;
                _highlightMatches(pane, tokens);
            }
            continue;
        }

        let paneHasMatch = false;
        for (const group of groups) {
            const titleEl = group.querySelector(':scope > .slcp-sp-group-title');
            const titleText = (titleEl?.textContent || '').toLocaleLowerCase();
            const groupHay = tabLabelLower + ' ' + titleText;
            const titleMatched = matchesAll(groupHay);

            const children = [...group.children].filter(ch => ch !== titleEl);
            let groupHasItemMatch = false;

            if (titleMatched) {
                groupHasItemMatch = true;
                matchedItems += Math.max(1, children.length);
            } else {
                for (const child of children) {
                    const childHay = groupHay + ' ' + _itemSearchHaystack(child);
                    if (matchesAll(childHay)) {
                        groupHasItemMatch = true;
                        matchedItems++;
                        const subChecks = [...child.querySelectorAll(':scope > .slcp-sp-check')];
                        if (subChecks.length > 2) {
                            const childLabel = (child.querySelector(':scope > .slcp-sp-label')?.textContent || '').toLocaleLowerCase();
                            if (!matchesAll(groupHay + ' ' + childLabel)) {
                                for (const sub of subChecks) {
                                    if (!matchesAll(groupHay + ' ' + childLabel + ' ' + _itemSearchHaystack(sub))) {
                                        sub.classList.add('slcp-sp-search-hidden');
                                    }
                                }
                            }
                        }
                    } else {
                        child.classList.add('slcp-sp-search-hidden');
                    }
                }
            }

            if (groupHasItemMatch) {
                paneHasMatch = true;
                if (titleEl) {
                    const badge = document.createElement('span');
                    badge.className = 'slcp-sp-search-tab-badge';
                    badge.textContent = tabLabel;
                    titleEl.appendChild(badge);
                }
                _highlightMatches(group, tokens);
            } else {
                group.classList.add('slcp-sp-search-hidden');
            }
        }

        pane.style.display = paneHasMatch ? '' : 'none';
        if (paneHasMatch) matchedTabs++;
    }

    if (body) {
        if (matchedTabs > 0) {
            const banner = document.createElement('div');
            banner.className = 'slcp-sp-search-banner';
            banner.textContent = t('Matching settings: {count}').replace('{count}',String(matchedItems));
            const resetBtn = document.createElement('button');
            resetBtn.type = 'button';
            resetBtn.className = 'slcp-sp-search-banner-clear';
            resetBtn.textContent = t('Clear search');
            resetBtn.addEventListener('click', () => {
                const inp = document.getElementById('slcp-sp-search');
                if (inp) { inp.value = ''; inp.focus(); }
                _applySettingsSearch('');
            });
            banner.appendChild(resetBtn);
            body.prepend(banner);
            body.scrollTop = 0;
        } else {
            const empty = document.createElement('div');
            empty.className = 'slcp-sp-search-empty';
            empty.textContent = t('No matching settings. Try a shorter search.');
            body.prepend(empty);
        }
    }
}

export function selectSettingsTab(pane) {
    const overlay = document.getElementById('slcp-settings-overlay');
    if (!overlay) return;
    _activeSettingsTab = pane;
    const searchInput = document.getElementById('slcp-sp-search');
    if (searchInput && searchInput.value) {
        searchInput.value = '';
        _applySettingsSearch('');
    }
    overlay.querySelectorAll('.slcp-sp-tab').forEach(t => {
        const isActive = t.dataset.sptab === pane;
        t.classList.toggle('active', isActive);
        t.setAttribute('aria-selected', String(isActive));

    });
    overlay.querySelectorAll('.slcp-sp-tab-pane').forEach(p => { p.style.display = p.id === `slcp-sp-pane-${pane}` ? '' : 'none'; });
    const body=overlay.querySelector('.slcp-sp-body'); if(body)body.scrollTop=0;
    if (pane === 'stats') import('../features/feature-stats.js').then(m => { const c = document.getElementById('slcp-sp-stats-container'); if (c) m.renderStatsPane(c); });
    if (pane === 'memory') return import('../features/feature-memory.js').then(m => m.setupMemorySettingsUI());
    if (pane === 'tools') return import('../features/feature-tools-ui.js').then(m => m.setupToolsSettingsUI());
    if (pane === 'about') _hydrateAboutTab();

}

export function closeSettingsPanel() {
    const overlay = document.getElementById('slcp-settings-overlay'); if (overlay) overlay.style.display = 'none';
    import('./ui-widgets.js').then(m => m.closeQPIconPicker());
}

// ─── Background Sync Helper ───────────────────────────────────────────────────

export function _syncBgToOverlay() {
    const s = getSettings(); const bgId = s.windowBg || 'none';
    ['slcp-sp-bg-type', 'slcp-bg-type'].forEach(id => { const el = document.getElementById(id); if (el) el.value = bgId; });
    const dim = s.windowBgDim ?? 50;
    ['slcp-sp-bg-dim', 'slcp-bg-dim'].forEach(id => { const el = document.getElementById(id); if (el) el.value = dim; });
    ['slcp-sp-bg-dim-val', 'slcp-bg-dim-val'].forEach(id => { const el = document.getElementById(id); if (el) el.textContent = `${dim}%`; });
}

// ─── Main Setup Functions ─────────────────────────────────────────────────────

export async function clearCurrentChatSessions(source, confirm = showCustomDialog) {
    await import('../index.js').then(m => m.ensureCopilotChat());
    const binding = captureChatStorageBinding();
    const ok = await confirm({ type: 'confirm', title: 'Clear All Sessions', message: 'Delete all Copilot sessions in this chat? This cannot be undone.', delayConfirm: 3 });
    if (!ok) return { status: 'cancelled' };
    const { charId, chatId } = binding;
    if (!isChatStorageBindingCurrent(binding)) {
        copilotNotice.warning('The chat changed before confirmation. No sessions were cleared.', EXT_DISPLAY);
        return { status: 'stale' };
    }
    _dbgAdd('SESSION_CLEAR_REQUESTED', { source, charId, chatId });
    try {
        const result = await initChatBucket({ forceReset: true, expectedStorage: binding });
        if (result?.status === 'stale') {
            copilotNotice.warning('The chat changed before confirmation. No sessions were cleared.', EXT_DISPLAY);
            return result;
        }
        if (result?.status !== 'cleared' && result?.status !== 'cleared-unconfirmed') {
            _dbgAdd('SESSION_CLEAR_UNCONFIRMED', { source, charId, chatId });
            copilotNotice.warning('Session deletion could not be confirmed. The current chat was preserved.', EXT_DISPLAY);
            return { status: 'unconfirmed' };
        }
        _dbgAdd('SESSION_CLEAR_DONE', { source, charId, chatId });
        const activation = getSessionActivationToken();
        Promise.all([import('./ui-chat.js'), import('../index.js')]).then(([chat, app]) => {
            if (activation !== getSessionActivationToken() || !isActiveSessionReady()) return;
            chat.renderSession?.(getCurrentSession()); app.refreshSessionDropdown?.();
        });
        if (result.status === 'cleared-unconfirmed') copilotNotice.warning('Sessions were cleared locally, but the chat link save was not confirmed. A missing-link recovery may be needed after reload.', EXT_DISPLAY);
        else copilotNotice.success('Sessions cleared.', EXT_DISPLAY);
        return result;
    } catch (e) {
        _dbgAdd('SESSION_CLEAR_FAILED', { source, charId, chatId, error: e?.message || String(e), stack: e?.stack });
        copilotNotice.error(copilotNoticeFormat("Failed to clear sessions: {0}", (copilotNoticeDetail(e.message))), EXT_DISPLAY);
        return { status: 'failed' };
    }
}

export function setupSettingsHandlers() {
    setupDefaultPromptPreviews();
    for (const id of ['slcp-reset-prompt-editing', 'slcp-sp-reset-prompt-editing']) document.getElementById(id)?.addEventListener('click', () =>
        _resetPrompt('promptProposalGuidance', DEFAULT_PROMPT_EDITING_INSTRUCTIONS, 'slcp-proposal-guidance', 'slcp-sp-proposal-guidance', 'Prompt Editing Instructions'));
    _bindAllSettings();

    // ── forceStreaming button group ──
    document.querySelectorAll('#slcp-st-stream-auto, #slcp-st-stream-on, #slcp-st-stream-off').forEach(btn => {
        btn.addEventListener('click', () => {
            const val = btn.dataset.stream; getSettings().forceStreaming = val; saveSettings();
            syncOverlayUI('forceStreaming', val); _markDirty('config');
        });
    });

    // ── Reset buttons ──
    const _resetPrompt = async (key, defaultVal, stId, spId, label) => {
        const ok = await showCustomDialog({ type: 'confirm', title: copilotNoticeFormat("Reset {0}", (copilotNoticeDetail(label))), message: `Reset to default?` }); if (!ok) return;
        getSettings()[key] = '';   // '' = use the built-in default
        saveSettings(); _markDirty('config');
        const displayVal = defaultVal || (key === 'charEditPrompt' ? DEFAULT_CHAR_EDIT_DIRECTIVE.trim() : key === 'chatEditPrompt' ? DEFAULT_CHAT_EDIT_DIRECTIVE.trim() : key === 'lorebookManagePrompt' ? DEFAULT_LB_MANAGE_PROMPT : key === 'memoryManagePrompt' ? DEFAULT_MEMORY_PROMPT : DEFAULT_SYSTEM_PROMPT);
        [stId, spId].forEach(id => { const el = document.getElementById(id); if (el) el.value = displayVal; });
        import('./ui-chat.js').then(m => m.updateMsgCount(getCurrentSession()));
        copilotNotice.success(copilotNoticeFormat("{0} reset.", (copilotNoticeDetail(label))), EXT_DISPLAY);
    };
    document.getElementById('slcp-reset-prompt')?.addEventListener('click', () => _resetPrompt('systemPrompt', DEFAULT_SYSTEM_PROMPT, 'slcp-sysprompt', 'slcp-sp-sysprompt', 'System Prompt'));
    document.getElementById('slcp-reset-char-edit-prompt')?.addEventListener('click', async () => {
        const ok = await showCustomDialog({ type: 'confirm', title: 'Reset Char Edit Prompt', message: 'Reset to built-in default?' }); if (!ok) return;
        getSettings().charEditPrompt = ''; saveSettings(); _markDirty('config');
        ['slcp-char-edit-prompt', 'slcp-sp-char-edit-prompt'].forEach(id => { const el = document.getElementById(id); if (el) el.value = DEFAULT_CHAR_EDIT_DIRECTIVE.trim(); });
        import('./ui-chat.js').then(m => m.updateMsgCount(getCurrentSession())); copilotNotice.success('Char edit prompt reset.', EXT_DISPLAY);
    });
    document.getElementById('slcp-reset-lb-prompt')?.addEventListener('click', async () => {
        const ok = await showCustomDialog({ type: 'confirm', title: 'Reset Lorebook Prompt', message: 'Reset to default?' }); if (!ok) return;
        getSettings().lorebookManagePrompt = ''; saveSettings();
        ['slcp-lb-manage-prompt', 'slcp-sp-lb-manage-prompt'].forEach(id => { const el = document.getElementById(id); if (el) el.value = DEFAULT_LB_MANAGE_PROMPT; });
        copilotNotice.success('Lorebook prompt reset.', EXT_DISPLAY);
    });
    document.getElementById('slcp-reset-memory-prompt')?.addEventListener('click', async () => {
        const ok = await showCustomDialog({ type: 'confirm', title: 'Reset Prompt', message: 'Reset memory prompt to default?' }); if (!ok) return;
        getSettings().memoryManagePrompt = ''; saveSettings();
        ['slcp-memory-prompt', 'slcp-sp-memory-prompt'].forEach(id => { const el = document.getElementById(id); if (el) el.value = DEFAULT_MEMORY_PROMPT; });
        import('./ui-chat.js').then(m => m.updateMsgCount(getCurrentSession())); copilotNotice.success(uiText('Prompt reset.'), EXT_DISPLAY);
    });

    // ── Profile management (ST drawer) ──
    document.getElementById('slcp-profile-select')?.addEventListener('change', async () => {
        const sel = document.getElementById('slcp-profile-select'); const name = sel.value;
        if (isConfigProfileDirty()) {
            const ok = await showCustomDialog({ type: 'confirm', title: 'Unsaved Configuration', message: 'You have unsaved changes. Switch anyway?' });
            if (!ok) { sel.value = getSettings().activeProfile || ''; return; }
        }
        if (name) loadProfile(name); updateBindingSection();
    });
    document.getElementById('slcp-profile-save')?.addEventListener('click', async () => {
        const sel = document.getElementById('slcp-profile-select'); let name = sel?.value;
        if (!name) { name = await showCustomDialog({ type: 'prompt', title: 'Save Configuration', message: 'Enter a name for this configuration:', placeholder: 'My Config' }); if (!name?.trim()) return; name = name.trim(); }
        saveProfile(name); refreshProfilesDropdown(); if (sel) sel.value = name;
        updateBindingSection(); copilotNotice.success(copilotNoticeFormat("Saved \"{0}\"", (name)), EXT_DISPLAY); _clearDirty('config');
    });
    document.getElementById('slcp-profile-create-new')?.addEventListener('click', async () => {
        const name = await showCustomDialog({ type: 'prompt', title: 'New Configuration', message: 'Enter a name for the new default profile:', placeholder: 'New Config' }); if (!name?.trim()) return;
        const n = name.trim(); const s = getSettings();
        s.profiles[n] = { systemPrompt: '', includeSystemPrompt: true, includeAuthorsNote: true, includeCharacterCard: true, includeUserPersonality: true, contextDepth: 15, localHistoryLimit: 50, connectionSource: 'default', connectionProfileId: '', maxTokens: 8200 };
        saveSettings(); refreshProfilesDropdown(); loadProfile(n);
        const sel = document.getElementById('slcp-profile-select'); if (sel) sel.value = n;
        updateBindingSection(); copilotNotice.success(copilotNoticeFormat("Created \"{0}\"", (n)), EXT_DISPLAY);
    });
    document.getElementById('slcp-profile-duplicate')?.addEventListener('click', async () => {
        const sel = document.getElementById('slcp-profile-select'); if (!sel?.value) return copilotNotice.info('No configuration selected.', EXT_DISPLAY);
        const newName = await showCustomDialog({ type: 'prompt', title: 'Duplicate Configuration', message: 'Name for the new profile:', defaultValue: sel.value + ' (Copy)' }); if (!newName?.trim()) return;
        const n = newName.trim(); const s = getSettings(); const p = s.profiles[sel.value]; if (!p) return;
        s.profiles[n] = JSON.parse(JSON.stringify(p)); saveSettings(); refreshProfilesDropdown(); refreshSPProfilesDropdown(); loadProfile(n);
        const newSel = document.getElementById('slcp-profile-select'); if (newSel) newSel.value = n;
        updateBindingSection(); copilotNotice.success(copilotNoticeFormat("Duplicated as \"{0}\"", (n)), EXT_DISPLAY);
    });
    document.getElementById('slcp-profile-rename')?.addEventListener('click', async () => {
        const sel = document.getElementById('slcp-profile-select'); if (!sel?.value) return copilotNotice.info('No configuration selected.', EXT_DISPLAY);
        const newName = await showCustomDialog({ type: 'prompt', title: 'Rename Configuration', message: 'New name:', defaultValue: sel.value }); if (!newName?.trim() || newName.trim() === sel.value) return;
        const s = getSettings(); const p = s.profiles[sel.value]; if (!p) return;
        s.profiles[newName.trim()] = p; delete s.profiles[sel.value];
        if (s.activeProfile === sel.value) s.activeProfile = newName.trim();
        for (const k in s.profileBindings) { if (s.profileBindings[k] === sel.value) s.profileBindings[k] = newName.trim(); }
        saveSettings(); refreshProfilesDropdown();
        const newSel = document.getElementById('slcp-profile-select'); if (newSel) newSel.value = newName.trim();
        updateBindingSection(); copilotNotice.success('Renamed.', EXT_DISPLAY);
    });
    document.getElementById('slcp-profile-delete')?.addEventListener('click', async () => {
        const sel = document.getElementById('slcp-profile-select'); if (!sel?.value) return;
        const s = getSettings(); if (Object.keys(s.profiles).length <= 1) { copilotNotice.warning('Cannot delete the last remaining configuration profile.', EXT_DISPLAY); return; }
        const ok = await showCustomDialog({ type: 'confirm', title: 'Delete Configuration', message: copilotNoticeFormat("Delete \"{0}\"?", (sel.value)) }); if (!ok) return;
        deleteProfile(sel.value); refreshProfilesDropdown(); updateBindingSection(); copilotNotice.success('Deleted.', EXT_DISPLAY);
    });
    document.getElementById('slcp-bind-char')?.addEventListener('click', () => {
        const sel = document.getElementById('slcp-profile-select'); if (!sel?.value) return;
        const s = getSettings(); const { charId } = getBindingKey(); const key = `char_${charId}`;
        if (s.profileBindings[key] === sel.value) delete s.profileBindings[key]; else s.profileBindings[key] = sel.value;
        _dbgAdd(s.profileBindings[key] ? 'PROFILE_BIND' : 'PROFILE_UNBIND', { target: 'char', profile: sel.value }); saveSettings(); updateBindingSection();
    });
    document.getElementById('slcp-bind-chat')?.addEventListener('click', () => {
        const sel = document.getElementById('slcp-profile-select'); if (!sel?.value) return;
        const s = getSettings(); const { charId, chatId } = getBindingKey(); const key = `chat_${charId}_${chatId}`;
        if (s.profileBindings[key] === sel.value) delete s.profileBindings[key]; else s.profileBindings[key] = sel.value;
        _dbgAdd(s.profileBindings[key] ? 'PROFILE_BIND' : 'PROFILE_UNBIND', { target: 'chat', profile: sel.value }); saveSettings(); updateBindingSection();
    });

    // ── Misc buttons ──
    document.getElementById('slcp-cleanup-files')?.addEventListener('click', () => import('../features/feature-storage-cleanup.js').then(m => m.runOrphanCleanup()));
    document.getElementById('slcp-open-window')?.addEventListener('click', () => import('./ui-window.js').then(m => m.showWindow()));
    document.getElementById('slcp-download-debug')?.addEventListener('click', () => import('../utils/util-debug.js').then(m => m.dbgDownload()));
    document.getElementById('slcp-open-memory-settings')?.addEventListener('click', () => openSettingsPanel('memory'));
    document.getElementById('slcp-open-tools-settings')?.addEventListener('click', () => openSettingsPanel('tools'));
    document.getElementById('slcp-clear-sessions')?.addEventListener('click', () => clearCurrentChatSessions('st-drawer'));

    refreshSPProfilesDropdown();
}

export function syncPurposeDependencies() {
    const settings=getSettings();
    for (const [id,key,notice] of [['slcp-memory-dependent','memoryEnabled','slcp-memory-paused'],['slcp-tools-dependent','toolsEnabled','slcp-tools-paused']]) {
        const group=document.getElementById(id),message=document.getElementById(notice),off=!settings[key];
        if(group && group.disabled!==off)group.disabled=off;
        if(message && message.hidden===off)message.hidden=!off;
    }
}

export function setupSettingsPanelListeners() {
    setupDefaultPromptPreviews();
    document.addEventListener('slcp-settings-updated', syncPurposeDependencies);
    syncPurposeDependencies();
    const overlay = document.getElementById('slcp-settings-overlay'); if (!overlay) return;

    document.getElementById('slcp-sp-close')?.addEventListener('click', () => closeSettingsPanel());
    let _spMD = null;
    overlay.addEventListener('mousedown', e => { _spMD = e.target; });
    overlay.addEventListener('click', e => { if (e.target === overlay && _spMD === overlay) closeSettingsPanel(); });

    overlay.querySelectorAll('.slcp-sp-tab').forEach(tab => {
        tab.addEventListener('click', () => selectSettingsTab(tab.dataset.sptab));
    });
    const searchInput = document.getElementById('slcp-sp-search');
    const searchClear = document.getElementById('slcp-sp-search-clear');
    searchInput?.addEventListener('input', () => _applySettingsSearch(searchInput.value));
    searchClear?.addEventListener('click', () => {
        if (!searchInput) return;
        searchInput.value = '';
        _applySettingsSearch('');
        searchInput.focus();
    });
    searchInput?.addEventListener('keydown', e => {
        if (e.key === 'Escape' && searchInput.value) {
            e.stopPropagation();
            searchInput.value = '';
            _applySettingsSearch('');
        }
    });

    // ── SP forceStreaming ──
    document.querySelectorAll('.slcp-stream-btn:not(.slcp-ov-stream-btn)').forEach(btn => {
        btn.addEventListener('click', () => {
            const val = btn.dataset.stream; getSettings().forceStreaming = val; saveSettings();
            syncOverlayUI('forceStreaming', val); _markDirty('config');
        });
    });

    // ── SP Profile management ──
    document.getElementById('slcp-sp-profile-select')?.addEventListener('change', async () => {
        const sel = document.getElementById('slcp-sp-profile-select'); if (!sel?.value) return;
        if (isConfigProfileDirty()) {
            const ok = await showCustomDialog({ type: 'confirm', title: 'Unsaved Configuration', message: 'Unsaved changes. Switch anyway?' });
            if (!ok) { sel.value = getSettings().activeProfile || ''; return; }
        }
        loadProfile(sel.value); syncSPFromSettings(); updateSettingsUI(); updateSPBindingSection();
    });
    document.getElementById('slcp-sp-profile-save')?.addEventListener('click', async () => {
        const sel = document.getElementById('slcp-sp-profile-select'); let name = sel?.value;
        if (!name) { name = await showCustomDialog({ type: 'prompt', title: 'Save Configuration', message: 'Profile name:', placeholder: 'My Config' }); if (!name?.trim()) return; name = name.trim(); }
        saveProfile(name); refreshSPProfilesDropdown(); refreshProfilesDropdown(); if (sel) sel.value = name;
        updateSPBindingSection(); copilotNotice.success(copilotNoticeFormat("Saved \"{0}\"", (name)), EXT_DISPLAY); _clearDirty('config');
    });
    document.getElementById('slcp-sp-profile-create')?.addEventListener('click', async () => {
        const name = await showCustomDialog({ type: 'prompt', title: 'New Configuration', message: 'Name:', placeholder: 'New Config' }); if (!name?.trim()) return;
        const n = name.trim(); const s = getSettings();
        s.profiles[n] = { systemPrompt: '', includeSystemPrompt: true, includeAuthorsNote: true, includeCharacterCard: true, includeUserPersonality: true, contextDepth: 15, localHistoryLimit: 50, connectionSource: 'default', connectionProfileId: '', maxTokens: 8200, applyRegexToContext: true };
        saveSettings(); refreshSPProfilesDropdown(); refreshProfilesDropdown(); loadProfile(n); syncSPFromSettings(); updateSettingsUI();
        const sel = document.getElementById('slcp-sp-profile-select'); if (sel) sel.value = n;
        updateSPBindingSection(); copilotNotice.success(copilotNoticeFormat("Created \"{0}\"", (n)), EXT_DISPLAY);
    });
    document.getElementById('slcp-sp-profile-duplicate')?.addEventListener('click', async () => {
        const sel = document.getElementById('slcp-sp-profile-select'); if (!sel?.value) return copilotNotice.info('No configuration selected.', EXT_DISPLAY);
        const newName = await showCustomDialog({ type: 'prompt', title: 'Duplicate Configuration', message: 'Name for the new profile:', defaultValue: sel.value + ' (Copy)' }); if (!newName?.trim()) return;
        const n = newName.trim(); const s = getSettings(); const p = s.profiles[sel.value]; if (!p) return;
        s.profiles[n] = JSON.parse(JSON.stringify(p)); saveSettings(); refreshSPProfilesDropdown(); refreshProfilesDropdown(); loadProfile(n); syncSPFromSettings(); updateSettingsUI();
        const newSel = document.getElementById('slcp-sp-profile-select'); if (newSel) newSel.value = n;
        updateSPBindingSection(); copilotNotice.success(copilotNoticeFormat("Duplicated as \"{0}\"", (n)), EXT_DISPLAY);
    });
    document.getElementById('slcp-sp-profile-rename')?.addEventListener('click', async () => {
        const sel = document.getElementById('slcp-sp-profile-select'); if (!sel?.value) return;
        const newName = await showCustomDialog({ type: 'prompt', title: 'Rename', message: 'New name:', defaultValue: sel.value }); if (!newName?.trim() || newName.trim() === sel.value) return;
        const s = getSettings(); const p = s.profiles[sel.value]; if (!p) return;
        s.profiles[newName.trim()] = p; delete s.profiles[sel.value];
        if (s.activeProfile === sel.value) s.activeProfile = newName.trim();
        for (const k in s.profileBindings) { if (s.profileBindings[k] === sel.value) s.profileBindings[k] = newName.trim(); }
        saveSettings(); refreshSPProfilesDropdown(); refreshProfilesDropdown();
        const newSel = document.getElementById('slcp-sp-profile-select'); if (newSel) newSel.value = newName.trim();
        updateSPBindingSection(); copilotNotice.success('Renamed.', EXT_DISPLAY);
    });
    document.getElementById('slcp-sp-profile-delete')?.addEventListener('click', async () => {
        const sel = document.getElementById('slcp-sp-profile-select'); if (!sel?.value) return;
        const s = getSettings(); if (Object.keys(s.profiles).length <= 1) { copilotNotice.warning('Cannot delete the last profile.', EXT_DISPLAY); return; }
        const ok = await showCustomDialog({ type: 'confirm', title: 'Delete Profile', message: copilotNoticeFormat("Delete \"{0}\"?", (sel.value)) }); if (!ok) return;
        deleteProfile(sel.value); refreshSPProfilesDropdown(); refreshProfilesDropdown(); updateSPBindingSection(); copilotNotice.success('Deleted.', EXT_DISPLAY);
    });
    document.getElementById('slcp-sp-bind-char')?.addEventListener('click', () => {
        const sel = document.getElementById('slcp-sp-profile-select'); if (!sel?.value) return;
        const s = getSettings(); const { charId } = getBindingKey(); const key = `char_${charId}`;
        if (s.profileBindings[key] === sel.value) delete s.profileBindings[key]; else s.profileBindings[key] = sel.value;
        saveSettings(); updateSPBindingSection(); document.getElementById('slcp-sp-bind-char')?.classList.toggle('active', s.profileBindings[key] === sel.value);
    });
    document.getElementById('slcp-sp-bind-chat')?.addEventListener('click', () => {
        const sel = document.getElementById('slcp-sp-profile-select'); if (!sel?.value) return;
        const s = getSettings(); const { charId, chatId } = getBindingKey(); const key = `chat_${charId}_${chatId}`;
        if (s.profileBindings[key] === sel.value) delete s.profileBindings[key]; else s.profileBindings[key] = sel.value;
        saveSettings(); updateSPBindingSection(); document.getElementById('slcp-sp-bind-chat')?.classList.toggle('active', s.profileBindings[key] === sel.value);
    });

    // ── SP conn profile ──
    document.getElementById('slcp-sp-conn-profile')?.addEventListener('change', e => {
        getSettings().connectionProfileId = e.target.value; saveSettings(); syncOverlayUI('connectionProfileId', e.target.value); _markDirty('config');
    });

    // ── SP Reset buttons ──
    document.getElementById('slcp-sp-reset-context-ack')?.addEventListener('click', async () => {
        const text = document.getElementById('slcp-sp-context-ack-text');
        if (!text || text.value === DEFAULT_CONTEXT_ACKNOWLEDGEMENT) return;
        const ok = await showCustomDialog({ type: 'confirm', title: 'Restore Default Acknowledgement', message: 'Replace the current global acknowledgement text?' });
        if (!ok) return;
        text.value = DEFAULT_CONTEXT_ACKNOWLEDGEMENT;
        text.dispatchEvent(new Event('input', { bubbles: true }));
    });
    document.getElementById('slcp-sp-reset-prompt')?.addEventListener('click', async () => {
        const ok = await showCustomDialog({ type: 'confirm', title: 'Reset System Prompt', message: 'Reset to default?' }); if (!ok) return;
        getSettings().systemPrompt = ''; saveSettings(); _markDirty('config');
        ['slcp-sp-sysprompt', 'slcp-sysprompt'].forEach(id => { const el = document.getElementById(id); if (el) el.value = DEFAULT_SYSTEM_PROMPT; });
        import('./ui-chat.js').then(m => m.updateMsgCount(getCurrentSession())); copilotNotice.success('System prompt reset.', EXT_DISPLAY);
    });
    document.getElementById('slcp-sp-reset-lb-prompt')?.addEventListener('click', async () => {
        const ok = await showCustomDialog({ type: 'confirm', title: 'Reset LB Prompt', message: 'Reset to default?' }); if (!ok) return;
        getSettings().lorebookManagePrompt = ''; saveSettings(); _markDirty('config');
        ['slcp-sp-lb-manage-prompt', 'slcp-lb-manage-prompt'].forEach(id => { const el = document.getElementById(id); if (el) el.value = DEFAULT_LB_MANAGE_PROMPT; });
        copilotNotice.success('Lorebook prompt reset.', EXT_DISPLAY);
    });
    document.getElementById('slcp-sp-reset-char-edit-prompt')?.addEventListener('click', async () => {
        const ok = await showCustomDialog({ type: 'confirm', title: 'Reset Char Edit Prompt', message: 'Reset to built-in default?' }); if (!ok) return;
        getSettings().charEditPrompt = ''; saveSettings(); _markDirty('config');
        ['slcp-sp-char-edit-prompt', 'slcp-char-edit-prompt'].forEach(id => { const el = document.getElementById(id); if (el) el.value = DEFAULT_CHAR_EDIT_DIRECTIVE.trim(); });
        import('./ui-chat.js').then(m => m.updateMsgCount(getCurrentSession())); copilotNotice.success('Char edit prompt reset.', EXT_DISPLAY);
    });
    document.getElementById('slcp-sp-reset-chat-edit-prompt')?.addEventListener('click', async () => {
        const ok = await showCustomDialog({ type: 'confirm', title: 'Reset Chat Edit Prompt', message: 'Reset to default?' }); if (!ok) return;
        getSettings().chatEditPrompt = ''; saveSettings(); _markDirty('config');
        ['slcp-sp-chat-edit-prompt', 'slcp-chat-edit-prompt-st'].forEach(id => { const el = document.getElementById(id); if (el) el.value = DEFAULT_CHAT_EDIT_DIRECTIVE.trim(); });
        import('./ui-chat.js').then(m => m.updateMsgCount(getCurrentSession())); copilotNotice.success('Chat edit prompt reset.', EXT_DISPLAY);
    });
    document.getElementById('slcp-sp-reset-memory-prompt')?.addEventListener('click', async () => {
        const ok = await showCustomDialog({ type: 'confirm', title: 'Reset Prompt', message: 'Reset memory prompt to default?' }); if (!ok) return;
        getSettings().memoryManagePrompt = ''; saveSettings();
        ['slcp-sp-memory-prompt', 'slcp-memory-prompt'].forEach(id => { const el = document.getElementById(id); if (el) el.value = DEFAULT_MEMORY_PROMPT; });
        copilotNotice.success(uiText('Prompt reset.'), EXT_DISPLAY);
    });
    document.getElementById('slcp-sp-tools-reset')?.addEventListener('click', async () => {
        const ok = await showCustomDialog({ type: 'confirm', title: 'Reset Prompt', message: 'Reset tools prompt to default?' }); if (!ok) return;
        getSettings().toolsSystemPrompt = ''; saveSettings();
        const ta = document.getElementById('slcp-sp-tools-prompt'); if (ta) ta.value = DEFAULT_TOOLS_PROMPT;
        copilotNotice.success('Tools prompt reset.', EXT_DISPLAY);
    });

    // ── Misc SP ──
    document.getElementById('slcp-sp-cleanup-files')?.addEventListener('click', () => import('../features/feature-storage-cleanup.js').then(m => m.runOrphanCleanup()));
    document.getElementById('slcp-sp-open-changelog')?.addEventListener('click', () => { closeSettingsPanel(); import('./ui-widgets.js').then(m => m.openChangelog()); });
    document.getElementById('slcp-sp-download-debug')?.addEventListener('click', () => import('../utils/util-debug.js').then(m => m.dbgDownload()));
    document.getElementById('slcp-sp-clear-sessions')?.addEventListener('click', () => clearCurrentChatSessions('settings-overlay'));
    document.getElementById('slcp-sp-reset-all-overrides')?.addEventListener('click', async () => {
        if (!hasSessionOverrides()) { copilotNotice.info('No session overrides active.', EXT_DISPLAY); return; }
        const ok = await showCustomDialog({ type: 'confirm', title: 'Reset Session Overrides', message: 'Clear all session overrides for this session?' }); if (!ok) return;
        clearAllSessionOverrides(); syncSPFromSettings();
        import('./ui-chat.js').then(m => m.updateMsgCount(getCurrentSession())); copilotNotice.success('Session overrides cleared.', EXT_DISPLAY);
    });

    // ── Session Override bindings ──
    const bindOv = (id, key, isCheckbox = false, toVal = null) => {
        const el = document.getElementById(id); if (!el) return;
        el.addEventListener(isCheckbox ? 'change' : 'input', () => {
            const raw = isCheckbox ? el.checked : el.value;
            _syncOvToGlobal(key, (raw === '' || raw === undefined) ? undefined : (toVal ? toVal(raw) : raw));
        });
    };
    const bindOvSel = (id, key) => { const el = document.getElementById(id); if (!el) return; el.addEventListener('change', () => _syncOvToGlobal(key, el.value || undefined)); };

    const ovDs = document.getElementById('slcp-sp-ov-depth-slider'); const ovDv = document.getElementById('slcp-sp-ov-depth-val');
    if (ovDs) { ovDs.addEventListener('input', () => { if (ovDv) ovDv.textContent = ovDs.value; }); ovDs.addEventListener('change', () => _syncOvToGlobal('contextDepth', parseInt(ovDs.value))); }

    document.getElementById('slcp-sp-ov-conn-source')?.addEventListener('change', e => {
        _syncOvToGlobal('connectionSource', e.target.value);
        const pg = document.getElementById('slcp-sp-ov-profile-group'); const cg = document.getElementById('slcp-sp-ov-custom-profile-group');
        if (pg) pg.style.display = e.target.value === 'profile' ? '' : 'none';
        if (cg) cg.style.display = e.target.value === 'custom' ? '' : 'none';
        if (e.target.value === 'profile') updateSPConnProfileList();
    });
    bindOv('slcp-sp-ov-custom-url', 'customUrl'); bindOv('slcp-sp-ov-custom-key', 'customKey'); bindOv('slcp-sp-ov-custom-model', 'customModel');
    bindOvSel('slcp-sp-ov-conn-profile', 'connectionProfileId');
    bindOv('slcp-sp-ov-max-tokens', 'maxTokens', false, Number); bindOv('slcp-sp-ov-history-limit', 'localHistoryLimit', false, Number);
    bindOv('slcp-sp-ov-reasoning-trim', 'reasoningTrimStrings'); bindOv('slcp-sp-ov-char-edit-prompt', 'charEditPrompt');
    bindOv('slcp-sp-ov-lb-manage-prompt', 'lorebookManagePrompt'); bindOv('slcp-sp-ov-chat-edit-prompt', 'chatEditPrompt');
    document.getElementById('slcp-sp-ov-sysprompt')?.addEventListener('input', e => _syncOvToGlobal('systemPrompt', e.target.value || undefined));
    bindOv('slcp-sp-ov-include-persona',    'includeUserPersonality',   true);
    bindOv('slcp-sp-ov-include-alt-swipes', 'includeAlternateSwipes',   true);
    bindOv('slcp-sp-ov-context-ack-enabled', 'contextAcknowledgementEnabled', true);
    document.getElementById('slcp-sp-ov-context-ack-text')?.addEventListener('input', e => {
        _syncOvToGlobal('contextAcknowledgementText', e.target.value);
    });
    bindOv('slcp-sp-ov-apply-regex',        'applyRegexToContext',      true);
    bindOv('slcp-sp-ov-char-edit-enabled',  'charEditAIEnabled',        true);
    bindOv('slcp-sp-ov-lb-ai-enabled',      'lorebookAIManageEnabled',  true);
    bindOv('slcp-sp-ov-chat-edit-enabled',  'chatEditAIEnabled',        true);
    bindOv('slcp-sp-ov-lb-auto-kw',         'lorebookAutoKeyword',      true);
    bindOv('slcp-sp-ov-proposal-guidance',  'promptProposalGuidance');
    const bindOvPmCheck = (id, key) => {
        const el = document.getElementById(id); if (!el) return;
        el.addEventListener('change', () => {
            _syncOvToGlobal(key, el.checked);
            import('./ui-prompt-manager.js').then(m => m.refreshPromptManager?.());
        });
    };
    bindOvPmCheck('slcp-sp-ov-import-default', 'includeSystemPrompt');
    bindOvPmCheck('slcp-sp-ov-native-proposals', 'nativePromptProposals');


    // Override streaming buttons
    document.querySelectorAll('.slcp-ov-stream-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            const val = btn.dataset.stream; _syncOvToGlobal('forceStreaming', val);
            document.querySelectorAll('.slcp-ov-stream-btn').forEach(b => {
                const active = b.dataset.stream === val; b.classList.toggle('active', active);
                b.style.color = active ? 'var(--slcp-accent)' : ''; b.style.borderColor = active ? 'var(--slcp-accent-dim)' : ''; b.style.background = active ? 'var(--slcp-accent-bg)' : '';
            });
        });
    });

    // CE override fields
    _CE_FIELDS_DEF.forEach(ceDef => {
        bindOv(ceDef.ovId, 'charField_' + ceDef.fk, true);
        if (ceDef.altGreetingPicker) {
            document.getElementById(ceDef.ovId)?.addEventListener('change', e => {
                const picker = document.getElementById('slcp-sp-ov-ce-alt-greetings-picker');
                if (picker) picker.style.display = e.target.checked ? '' : 'none';
                import('../features/feature-character-ui.js').then(m => m.refreshAltGreetingsPickers());
            });
        }
    });

    // Override clear buttons
    document.querySelectorAll('.slcp-sp-ov-clear[data-ovkey]').forEach(btn => {
        btn.addEventListener('click', () => {
            setSessionOverride(btn.dataset.ovkey, undefined);
            _resetOvElToEffective(btn.dataset.ovkey);
            updateSPOverrideIndicators();
            import('./ui-chat.js').then(m => m.updateMsgCount(getCurrentSession()));
        });
    });

    // ── SP background ──
    import('./ui-window.js').then(m => m._setupBgUpload('slcp-sp-bg-upload-btn', 'slcp-sp-bg-url', () => _syncBgToOverlay()));
}

// ─── Background Settings UI ───────────────────────────────────────────────────

export function buildBackgroundSettingsUI(container) {
    if (!container) return;
    container.innerHTML = '';
    const s = getSettings(); if (!s.customBackgrounds) s.customBackgrounds = {};
    const isSP = container.id === 'slcp-sp-bg-settings';

    const mkRow = () => { const d = document.createElement('div'); d.className = isSP ? 'slcp-sp-field' : ''; return d; };
    const mkLbl = text => { const l = document.createElement(isSP ? 'label' : 'b'); l.className = isSP ? 'slcp-sp-label' : ''; if (!isSP) l.style.cssText = 'font-size:11px;color:#888;display:block;margin-bottom:4px'; l.textContent = auditLabel(text); return l; };
    const mkBtn = (icon, label, cls, cb) => { const b = document.createElement('button'); b.className = isSP ? `slcp-action-btn${cls ? ' '+cls : ''}` : 'menu_button interactable'; b.innerHTML = `<i class="fa-solid fa-${icon}"></i><span>${escHtml(auditLabel(label))}</span>`; if (!isSP) b.style.flex = '1'; b.addEventListener('click', cb); return b; };

    const typeRow = mkRow(); const typeLbl = mkLbl('Background Type');
    const typeWrap = document.createElement('div'); typeWrap.style.cssText = 'display:flex;gap:6px;align-items:center';
    const typeSel = document.createElement('select'); typeSel.className = isSP ? 'slcp-sp-select text_pole' : 'text_pole'; typeSel.style.flex = '1';

    const renderDropdown = () => {
        typeSel.innerHTML = '<option value="none">'+escHtml(auditLabel('None'))+'</option>';
        if (Object.keys(s.customBackgrounds).length) {
            const grp = document.createElement('optgroup'); grp.label = auditLabel('Custom Backgrounds');
            for (const [key, bg] of Object.entries(s.customBackgrounds)) { const o = document.createElement('option'); o.value = key; o.textContent = bg.name; grp.appendChild(o); }
            typeSel.appendChild(grp);
        }
        typeSel.value = s.windowBg || 'none';
    };
    renderDropdown();
    typeWrap.appendChild(typeSel); typeRow.appendChild(typeLbl); typeRow.appendChild(typeWrap); container.appendChild(typeRow);

    const actWrap = document.createElement('div'); actWrap.style.cssText = isSP ? 'display:flex;gap:6px;margin-top:6px' : 'display:flex;gap:6px;margin-top:6px;align-items:center';
    const rebuildAll = () => { [document.getElementById('slcp-bg-settings'), document.getElementById('slcp-sp-bg-settings')].filter(Boolean).forEach(c => buildBackgroundSettingsUI(c)); import('./ui-window.js').then(m => m.applyWindowBackground()); };

    actWrap.appendChild(mkBtn('upload', 'Upload', '', () => {
        const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*,video/mp4,video/webm';
        inp.onchange = async () => {
            const file = inp.files?.[0]; if (!file) return;
            if (file.size > 25 * 1024 * 1024) { copilotNotice.warning('File too large (>25MB).', EXT_DISPLAY); return; }
            const dataUrl = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(null); r.readAsDataURL(file); });
            if (!dataUrl) return;
            const s2 = getSettings(); const id = 'bg_' + Date.now();
            s2.customBackgrounds[id] = { name: file.name, dataUrl, isVideo: file.type.startsWith('video/'), fit: 'cover' }; s2.windowBg = id; saveSettings(); rebuildAll();
        };
        inp.click();
    }));
    actWrap.appendChild(mkBtn('link', 'URL', '', async () => {
        const url = await showCustomDialog({ type: 'prompt', title: 'Add Background', message: 'Enter direct URL to image or video:', placeholder: 'https://...' });
        if (url?.trim()) {
            const s2 = getSettings(); const id = 'bg_' + Date.now();
            s2.customBackgrounds[id] = { name: 'URL Background', dataUrl: url.trim(), isVideo: url.endsWith('.mp4') || url.endsWith('.webm'), fit: 'cover' }; s2.windowBg = id; saveSettings(); rebuildAll();
        }
    }));
    actWrap.appendChild(mkBtn('pen', 'Rename', '', async () => {
        const val = typeSel.value; if (val === 'none') return;
        const newName = await showCustomDialog({ type: 'prompt', title: 'Rename Background', message: 'New name:', defaultValue: s.customBackgrounds[val]?.name });
        if (newName?.trim()) { s.customBackgrounds[val].name = newName.trim(); saveSettings(); rebuildAll(); }
    }));
    actWrap.appendChild(mkBtn('trash', 'Delete', isSP ? 'slcp-sp-danger-btn' : '', async () => {
        const val = typeSel.value; if (val === 'none') return;
        const ok = await showCustomDialog({ type: 'confirm', title: 'Delete Background', message: 'Delete this background?' }); if (!ok) return;
        const s2 = getSettings(); delete s2.customBackgrounds[val]; s2.windowBg = 'none'; saveSettings(); rebuildAll();
    }));
    container.appendChild(actWrap);

    const extraWrap = document.createElement('div'); extraWrap.style.marginTop = '12px';
    const fitRow = mkRow(); const fitLbl = mkLbl('Image/Video Fit');
    const fitSel = document.createElement('select'); fitSel.className = isSP ? 'slcp-sp-select text_pole' : 'text_pole'; fitSel.id = isSP ? 'slcp-sp-fit-sel' : 'slcp-fit-sel';
    ['cover','contain','fill','center'].forEach(f => { const o = document.createElement('option'); o.value = f; o.textContent = f; fitSel.appendChild(o); });
    fitSel.value = s.customBackgrounds[s.windowBg]?.fit || 'cover';
    fitSel.addEventListener('change', () => { if (s.windowBg !== 'none' && s.customBackgrounds[s.windowBg]) { s.customBackgrounds[s.windowBg].fit = fitSel.value; saveSettings(); import('./ui-window.js').then(m => m.applyWindowBackground()); } });
    fitRow.appendChild(fitLbl); fitRow.appendChild(fitSel); extraWrap.appendChild(fitRow);

    const dimRow = mkRow(); dimRow.style.marginTop = '8px'; const dimLbl = mkLbl('Darkness Overlay');
    const dimFlex = document.createElement('div'); dimFlex.className = isSP ? 'slcp-sp-row' : ''; if (!isSP) dimFlex.style.cssText = 'display:flex;align-items:center;gap:10px';
    const dimSlider = document.createElement('input'); dimSlider.type = 'range'; dimSlider.min = '0'; dimSlider.max = '100'; dimSlider.className = isSP ? 'slcp-slider' : 'neo-range-slider'; dimSlider.style.flex = '1'; dimSlider.value = s.windowBgDim ?? 50;
    const dimVal = document.createElement('span'); dimVal.style.cssText = isSP ? 'min-width:32px;text-align:right;font-size:11px;color:var(--slcp-accent)' : 'font-size:12px;min-width:34px;text-align:right;color:var(--SmartThemeQuoteColor,#a99bfb)'; dimVal.textContent = `${dimSlider.value}%`;
    dimSlider.addEventListener('input', () => { dimVal.textContent = `${dimSlider.value}%`; });
    dimSlider.addEventListener('change', () => { getSettings().windowBgDim = parseInt(dimSlider.value); saveSettings(); import('./ui-window.js').then(m => m.applyWindowBackground()); _syncBgToOverlay(); });
    dimFlex.appendChild(dimSlider); dimFlex.appendChild(dimVal); dimRow.appendChild(dimLbl); dimRow.appendChild(dimFlex); extraWrap.appendChild(dimRow);
    container.appendChild(extraWrap);

    const updateVis = () => { const isNone = typeSel.value === 'none'; extraWrap.style.display = isNone ? 'none' : 'block'; };
    updateVis();
    typeSel.addEventListener('change', () => { getSettings().windowBg = typeSel.value; saveSettings(); updateVis(); rebuildAll(); });
}

// ─── Quick Prompts Settings UI ────────────────────────────────────────────────

export function buildQPSettingsUI(container) {
    if (!container) return;
    container.innerHTML = '';
    const list = document.createElement('div'); list.className = 'slcp-qp-settings-list';

    const renderList = () => {
        list.innerHTML = '';
        const prompts = getSettings().quickPrompts || [];
        if (!prompts.length) { list.innerHTML = `<div style="font-size:11px;color:var(--slcp-text-muted);text-align:center;padding:10px 0">No quick prompts yet. Add one below.</div>`; }
        prompts.forEach((qp, idx) => {
            const row = document.createElement('div'); row.className = 'slcp-qp-settings-row';
            const iconBtn = document.createElement('button');
            iconBtn.type = 'button';
            iconBtn.className = 'slcp-qp-settings-icon-btn';
            iconBtn.setAttribute('aria-expanded', 'false');
            const updateIcon = () => {
                const label = `Change icon: ${getQPIconLabel(qp.icon)}`;
                iconBtn.innerHTML = renderQPIcon(qp.icon);
                iconBtn.title = label;
                iconBtn.setAttribute('aria-label', label);
            };
            updateIcon();
            iconBtn.addEventListener('click', async e => {
                e.stopPropagation();
                const mod = await import('./ui-widgets.js');
                if (!iconBtn.isConnected) return;
                mod.showQPIconPicker(iconBtn, qp.icon, icon => {
                    if (!getSettings().quickPrompts.includes(qp)) return;
                    qp.icon = icon;
                    saveSettings();
                    updateIcon();
                    mod.renderQuickPromptsBar();
                });
            });
            const labelInput = document.createElement('input'); labelInput.type = 'text'; labelInput.className = 'slcp-qp-settings-label-input slcp-sp-input'; labelInput.placeholder = uiText('Label'); labelInput.value = qp.label || '';
            labelInput.addEventListener('input', () => { getSettings().quickPrompts[idx].label = labelInput.value; saveSettings(); import('./ui-widgets.js').then(m => m.renderQuickPromptsBar()); });
            const moveUpBtn = document.createElement('button'); moveUpBtn.className = 'slcp-qp-settings-move'; moveUpBtn.textContent = '↑'; moveUpBtn.title = 'Move up'; moveUpBtn.disabled = idx === 0;
            moveUpBtn.addEventListener('click', () => { if (idx === 0) return; const arr = getSettings().quickPrompts; [arr[idx-1], arr[idx]] = [arr[idx], arr[idx-1]]; saveSettings(); renderList(); import('./ui-widgets.js').then(m => m.renderQuickPromptsBar()); });
            const moveDnBtn = document.createElement('button'); moveDnBtn.className = 'slcp-qp-settings-move'; moveDnBtn.textContent = '↓'; moveDnBtn.title = 'Move down'; moveDnBtn.disabled = idx === prompts.length - 1;
            moveDnBtn.addEventListener('click', () => { const arr = getSettings().quickPrompts; if (idx >= arr.length - 1) return; [arr[idx], arr[idx+1]] = [arr[idx+1], arr[idx]]; saveSettings(); renderList(); import('./ui-widgets.js').then(m => m.renderQuickPromptsBar()); });
            const delBtn = document.createElement('button'); delBtn.className = 'slcp-qp-settings-del'; delBtn.innerHTML = I.trash; delBtn.title = uiText('Delete');
            delBtn.addEventListener('click', async () => { const ok = await showCustomDialog({ type: 'confirm', title: 'Delete Prompt', message: copilotNoticeFormat("Delete \"{0}\"?", ((qp.label || copilotNoticeDetail('this prompt')))) }); if (!ok) return; getSettings().quickPrompts.splice(idx, 1); saveSettings(); renderList(); import('./ui-widgets.js').then(m => m.renderQuickPromptsBar()); });
            const textArea = document.createElement('textarea'); textArea.className = 'slcp-qp-settings-text slcp-sp-textarea'; textArea.placeholder = 'Prompt text… (supports {{user}}, {{char}} macros)'; textArea.rows = 2; textArea.value = qp.text || '';
            textArea.addEventListener('input', () => { getSettings().quickPrompts[idx].text = textArea.value; saveSettings(); });
            const controls = document.createElement('div'); controls.className = 'slcp-qp-settings-controls'; controls.appendChild(moveUpBtn); controls.appendChild(moveDnBtn); controls.appendChild(delBtn);
            const top = document.createElement('div'); top.className = 'slcp-qp-settings-row-top'; top.appendChild(iconBtn); top.appendChild(labelInput); top.appendChild(controls);
            row.appendChild(top); row.appendChild(textArea); list.appendChild(row);
        });
    };
    renderList();

    const addBtn = document.createElement('button'); addBtn.className = 'slcp-action-btn'; addBtn.style.marginTop = '8px'; addBtn.innerHTML = `${I.plus}<span>${escHtml(auditLabel('Add Prompt'))}</span>`;
    addBtn.addEventListener('click', async () => {
        const label = await showCustomDialog({ type: 'prompt', title: 'New Quick Prompt', message: 'Label for this prompt:', placeholder: 'My Prompt' }); if (label === null) return;
        getSettings().quickPrompts.push({ id: 'qp_'+Date.now(), label: label.trim() || 'Prompt', icon: DEFAULT_QP_ICON, text: '' }); saveSettings(); renderList(); import('./ui-widgets.js').then(m => m.renderQuickPromptsBar());
    });
    container.appendChild(list); container.appendChild(addBtn);
}
