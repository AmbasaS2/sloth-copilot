import { copilotNotice } from "./sloth-i18n.js";
import { EXT_DISPLAY } from '../constants.js';
import { t } from './sloth-i18n.js';
import { isComposingKey } from './sloth-runtime.js';

export function escHtml(str) {
    return String(str ?? '').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

export function fallbackCopy(text) {
    const previous = document.activeElement;
    const selection = globalThis.getSelection?.();
    const ranges = selection ? Array.from({ length: selection.rangeCount }, (_, i) => selection.getRangeAt(i).cloneRange()) : [];
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.cssText = 'position:fixed;opacity:0;top:0;left:0;width:1px;height:1px;';
    document.body.appendChild(ta);
    ta.focus(); ta.select();
    try {
        if (!document.execCommand?.('copy')) throw new Error('Copy is unavailable in this browser. Select the text and copy it manually.');
        return true;
    } finally {
        ta.remove();
        previous?.focus?.({ preventScroll: true });
        if (selection && ranges.length) { selection.removeAllRanges(); for (const range of ranges) selection.addRange(range); }
    }
}

export async function copyText(text) {
    try {
        if (globalThis.navigator?.clipboard?.writeText && globalThis.isSecureContext) {
            try { await navigator.clipboard.writeText(String(text)); }
            catch { fallbackCopy(String(text)); }
        } else fallbackCopy(String(text));
        copilotNotice?.success('Copied', EXT_DISPLAY);
        return true;
    } catch (error) {
        copilotNotice?.error(error.message || 'Copy is unavailable. Select the text and copy it manually.', EXT_DISPLAY);
        return false;
    }
}

export function autoResize(el) {
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
}

export function showCustomDialog({ type = 'alert', title = '', message = '', htmlMessage = '', defaultValue = '', placeholder = '', delayConfirm = 0, onRender = null }) {
    return new Promise(resolve => {
        const overlay = document.createElement('div');
        overlay.className = 'slcp-dialog-overlay';
        const isPrompt = type === 'prompt';
        const isConfirm = type === 'confirm';
        overlay.innerHTML = `
            <div class="slcp-dialog-box">
                ${title ? `<div class="slcp-dialog-title">${escHtml(t(title))}</div>` : ''}
                ${message ? `<div class="slcp-dialog-msg">${escHtml(t(message))}</div>` : (htmlMessage ? `<div class="slcp-dialog-msg">${htmlMessage}</div>` : '')}
                ${isPrompt ? `<input type="text" class="slcp-dialog-input" value="${escHtml(defaultValue)}" placeholder="${escHtml(t(placeholder))}">` : ''}
                <div class="slcp-dialog-btns">
                    ${(isPrompt || isConfirm) ? `<button class="slcp-dialog-btn slcp-dialog-cancel">${t('Cancel')}</button>` : ''}
                    <button class="slcp-dialog-btn slcp-dialog-ok${isConfirm ? ' danger' : ''}">${isConfirm ? t('Confirm') : t('OK')}</button>
                </div>
            </div>`;
        document.body.appendChild(overlay);
        const input = overlay.querySelector('.slcp-dialog-input');
        const okBtn = overlay.querySelector('.slcp-dialog-ok');
        const cancelBtn = overlay.querySelector('.slcp-dialog-cancel');

        let timerIntv = null;
        let currentDelay = delayConfirm;
        const origOkText = okBtn.textContent;

        let closed = false;
        const close = val => {
            if (closed) return;
            closed = true;
            if (timerIntv) clearInterval(timerIntv);
            overlay.classList.remove('visible');
            setTimeout(() => overlay.remove(), 150);
            resolve(val);
        };

        if (isConfirm && currentDelay > 0) {
            okBtn.disabled = true;
            okBtn.style.opacity = '0.5';
            okBtn.style.cursor = 'not-allowed';
            okBtn.textContent = `${origOkText} (${currentDelay})`;
            timerIntv = setInterval(() => {
                currentDelay--;
                if (currentDelay <= 0) {
                    clearInterval(timerIntv);
                    timerIntv = null;
                    okBtn.disabled = false;
                    okBtn.style.opacity = '1';
                    okBtn.style.cursor = '';
                    okBtn.textContent = origOkText;
                } else {
                    okBtn.textContent = `${origOkText} (${currentDelay})`;
                }
            }, 1000);
        }

        if (typeof onRender === 'function') onRender(overlay, close);

        if (input) { input.focus(); input.select(); }
        else setTimeout(() => { if (!closed && overlay.isConnected) (cancelBtn || okBtn).focus(); }, 50);

        okBtn.addEventListener('click', () => { if (!okBtn.disabled) close(isPrompt ? input.value : true); });
        cancelBtn?.addEventListener('click', () => close(isPrompt ? null : false));
        let _dlgMouseDownTarget = null;
        overlay.addEventListener('mousedown', e => { _dlgMouseDownTarget = e.target; });
        overlay.addEventListener('click', e => { if (e.target === overlay && _dlgMouseDownTarget === overlay) close(isPrompt ? null : false); });
        overlay.addEventListener('keydown', e => {
            if (e.key !== 'Enter' && e.key !== 'Escape') return;
            e.stopPropagation();
            if (isComposingKey(e)) return;
            // Buttons keep native keyboard activation; Enter on Cancel must never confirm.
            if (e.key === 'Enter' && e.target === input) {
                e.preventDefault();
                if (!okBtn.disabled) close(input.value);
            } else if (e.key === 'Escape') {
                e.preventDefault();
                close(isPrompt ? null : false);
            }
        });
        requestAnimationFrame(() => overlay.classList.add('visible'));
    });
}

export async function _fileToDataUrl(file) {
    return new Promise((res, rej) => {
        const r = new FileReader();
        r.onload = () => res(r.result);
        r.onerror = () => {
            rej(new Error('Read failed'));
        };
        r.readAsDataURL(file);
    });
}
