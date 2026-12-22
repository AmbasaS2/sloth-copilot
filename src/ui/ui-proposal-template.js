import { I } from '../constants.js';

function node(tag, className, text) {
    const element = document.createElement(tag);
    element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
}

export function createProposalTemplate({ title, count = '', iconHtml = I.book }) {
    const card = node('section', 'slcp-lb-proposal-card');
    const header = node('div', 'slcp-lb-proposal-header');
    const heading = node('div', 'slcp-lb-proposal-heading');
    heading.style.cssText = 'display:flex;align-items:center;gap:8px;flex:1;min-width:0;flex-wrap:wrap';
    const symbol = node('span', 'slcp-lb-proposal-icon'); symbol.innerHTML = iconHtml;
    const countBadge = node('span', 'slcp-lb-proposal-count', count);
    heading.append(symbol, node('span', 'slcp-lb-proposal-title', title), countBadge);
    const dismissButton = node('button', 'slcp-lb-proposal-dismiss');
    dismissButton.type = 'button'; dismissButton.innerHTML = I.x; dismissButton.title = 'Dismiss';
    dismissButton.setAttribute('aria-label', 'Dismiss proposed changes');
    header.append(heading, dismissButton);
    return { card, header, countBadge, dismissButton, list: node('div', 'slcp-lb-proposal-list'), footer: node('div', 'slcp-lb-proposal-footer') };
}

export function createProposalItemTemplate(className = '') {
    const item = node('div', 'slcp-lb-proposal-item ' + className);
    const header = node('div', 'slcp-lb-proposal-item-header');
    const meta = node('div', 'slcp-lb-proposal-item-meta');
    meta.style.cssText = 'display:flex;align-items:center;gap:8px;flex:1;min-width:0;flex-wrap:wrap';
    const actions = node('div', 'slcp-lb-proposal-item-btns');
    return { item, header, meta, actions };
}
