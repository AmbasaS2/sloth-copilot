import { copilotNotice } from "../utils/sloth-i18n.js";
import { t } from '../utils/sloth-i18n.js';
import { getCopilotData, requireCopilotData, saveCopilotData, ensureCopilotData, isCopilotDataReady } from '../session.js';
import { getSettings, saveSettings, getBindingKey } from '../session.js';
import { escHtml, showCustomDialog } from '../utils/util-dom.js';
import { EXT_DISPLAY } from '../constants.js';

export const SM = { msg:0, regen:1, sess:2, tokIn:3, tokOut:4, qp:5, lb:6, edit:7 };
const _STAT_N = 8;
const _STAT_META = [
    { key:'msg',   label:'Messages',    color:'#7c6dfa', icon:'fa-message' },
    { key:'regen', label:'Regens',      color:'#4caf7d', icon:'fa-rotate-right' },
    { key:'sess',  label:'Sessions',    color:'#ffb432', icon:'fa-list' },
    { key:'tokIn', label:'Tokens In',   color:'#5bc0eb', icon:'fa-arrow-right-to-bracket' },
    { key:'tokOut',label:'Tokens Out',  color:'#f06292', icon:'fa-arrow-right-from-bracket' },
    { key:'qp',    label:'QPrompts',    color:'#ff8a65', icon:'fa-bolt' },
    { key:'lb',    label:'LB Changes',  color:'#ab47bc', icon:'fa-book-open' },
    { key:'edit',  label:'Edits',       color:'#78909c', icon:'fa-pen-to-square' },
];

export function _ensureStats() {
    const s = getCopilotData();
    if (!s.stats) s.stats = { g:{}, c:{}, ch:{} };
    if (!s.stats.g) s.stats.g = {};
    if (!s.stats.c) s.stats.c = {};
    if (!s.stats.ch) s.stats.ch = {};
    return s.stats;
}

export function _statDateKey() {
    const d = new Date();
    return `${d.getFullYear()}${String(d.getMonth()+1).padStart(2,'0')}${String(d.getDate()).padStart(2,'0')}`;
}

export function _toDateKey(d) {
    return `${d.getFullYear()}${String(d.getMonth()+1).padStart(2,'0')}${String(d.getDate()).padStart(2,'0')}`;
}

export function recordStat(metricIdx, value = 1) {
    try {
        if (!isCopilotDataReady()) return;
        if (metricIdx < 0 || metricIdx >= _STAT_N || !value) return;
        const st = _ensureStats();
        const dk = _statDateKey();
        const { charId, chatId } = getBindingKey();
        const chk = `${charId}\x1f${chatId}`;
        const inc = obj => {
            if (!obj[dk]) obj[dk] = [0,0,0,0,0,0,0,0];
            obj[dk][metricIdx] = (obj[dk][metricIdx] || 0) + value;
        };
        inc(st.g);
        if (!st.c[charId]) st.c[charId] = {};
        inc(st.c[charId]);
        if (!st.ch[chk]) st.ch[chk] = {};
        inc(st.ch[chk]);
        saveCopilotData();
    } catch(_) {}
}

export function _statGetObj(scope) {
    const st = _ensureStats();
    const { charId, chatId } = getBindingKey();
    if (scope === 'g') return st.g;
    if (scope === 'ch') return st.ch[`${charId}\x1f${chatId}`] || {};
    return st.c[charId] || {};
}

export function getStatBuckets(scope, period) {
    const obj = _statGetObj(scope);
    const now = new Date();
    const EMPTY = () => new Array(_STAT_N).fill(0);
    const results = [];

    if (period === 'day') {
        for (let i = 29; i >= 0; i--) {
            const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
            const v = obj[_toDateKey(d)];
            const vals = v ? v.slice() : EMPTY();
            while (vals.length < _STAT_N) vals.push(0);
            const lbl = i === 0 ? 'Today' : `${d.getMonth()+1}/${d.getDate()}`;
            results.push({ label: lbl, vals });
        }
    } else if (period === 'week') {
        for (let w = 11; w >= 0; w--) {
            const wEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate() - w * 7);
            const wStart = new Date(wEnd.getFullYear(), wEnd.getMonth(), wEnd.getDate() - 6);
            const agg = EMPTY();
            for (let d = 0; d <= 6; d++) {
                const day = new Date(wStart.getFullYear(), wStart.getMonth(), wStart.getDate() + d);
                const v = obj[_toDateKey(day)];
                if (v) v.forEach((n, i) => { if (i < _STAT_N) agg[i] += (n || 0); });
            }
            results.push({ label: w === 0 ? 'This wk' : `${wStart.getMonth()+1}/${wStart.getDate()}`, vals: agg });
        }
    } else if (period === 'month') {
        for (let m = 11; m >= 0; m--) {
            const d = new Date(now.getFullYear(), now.getMonth() - m, 1);
            const y = d.getFullYear(), mo = d.getMonth();
            const agg = EMPTY();
            const days = new Date(y, mo + 1, 0).getDate();
            for (let day = 1; day <= days; day++) {
                const key = `${y}${String(mo+1).padStart(2,'0')}${String(day).padStart(2,'0')}`;
                const v = obj[key];
                if (v) v.forEach((n, i) => { if (i < _STAT_N) agg[i] += (n || 0); });
            }
            results.push({ label: d.toLocaleString('default', { month: 'short', year: m > 0 ? '2-digit' : undefined }), vals: agg });
        }
    } else {
        const allKeys = Object.keys(obj);
        const yearsSet = new Set(allKeys.map(k => k.slice(0,4)));
        yearsSet.add(String(now.getFullYear()));
        const years = [...yearsSet].sort();
        for (const y of years) {
            const agg = EMPTY();
            allKeys.forEach(k => {
                if (k.startsWith(y)) {
                    const v = obj[k];
                    if (v) v.forEach((n, i) => { if (i < _STAT_N) agg[i] += (n || 0); });
                }
            });
            results.push({ label: y, vals: agg });
        }
        if (!results.length) results.push({ label: String(now.getFullYear()), vals: EMPTY() });
    }
    return results;
}

export function getStatTotals(scope, period) {
    const values = period ? getStatBuckets(scope, period).map(b => b.vals) : Object.values(_statGetObj(scope));
    const totals = new Array(_STAT_N).fill(0);
    values.forEach(v => {
        if (Array.isArray(v)) v.forEach((n, i) => { if (i < _STAT_N) totals[i] += (n || 0); });
    });
    return totals;
}

export function _fmtNum(n) {
    if (n >= 1e6) return (n / 1e6).toFixed(1).replace(/\.0$/, '') + 'M';
    if (n >= 1e3) return (n / 1e3).toFixed(1).replace(/\.0$/, '') + 'K';
    return String(n);
}

let _statsState = { scope: 'g', period: 'day', metric: 0 };

export function renderStatsPane(container) {
    if (!container) return;
    container.replaceChildren();
    const intro = document.createElement('p');
    intro.className = 'slcp-usage-intro';
    intro.textContent = t('Copilot usage only. Token counts are recorded when available and are not a billing statement.');
    container.append(intro);
    const s = _statsState;

    const controls = document.createElement('div');
    controls.className = 'slcp-stats-controls';

    const mkPillRow = (label, items, stateKey, onSelect) => {
        const row = document.createElement('div');
        row.className = 'slcp-stats-pill-row';
        const lbl = document.createElement('span');
        lbl.className = 'slcp-stats-pill-label';
        lbl.textContent = t(label);
        row.appendChild(lbl);
        items.forEach(([val, txt]) => {
            const btn = document.createElement('button');
            btn.className = `slcp-stats-pill${s[stateKey] === val ? ' active' : ''}`;
            btn.textContent = t(txt);
            btn.dataset[stateKey] = val;
            btn.addEventListener('click', () => {
                if (_statsState[stateKey] === val) return;
                _statsState[stateKey] = val;
                container.querySelectorAll(`[data-${stateKey}]`).forEach(b => b.classList.toggle('active', b.dataset[stateKey] === val));
                onSelect(val);
            });
            row.appendChild(btn);
        });
        return row;
    };

    controls.appendChild(mkPillRow('Scope',
        [['g','Global'],['c','Character'],['ch','Chat']],
        'scope',
        () => { refreshStatCards(container); refreshStatsChart(container); }
    ));
    controls.appendChild(mkPillRow('Period',
        [['day','30 Days'],['week','12 Weeks'],['month','12 Mo'],['year','All Years']],
        'period',
        () => { refreshStatCards(container); refreshStatsChart(container); }
    ));
    container.appendChild(controls);

    const cardsWrap = document.createElement('div');
    cardsWrap.className = 'slcp-stats-cards';
    cardsWrap.id = 'slcp-stats-cards';
    container.appendChild(cardsWrap);

    const chartWrap = document.createElement('div');
    chartWrap.className = 'slcp-stats-chart-wrap';
    chartWrap.id = 'slcp-stats-chart-wrap';
    container.appendChild(chartWrap);

    const danger = document.createElement('div');
    danger.className = 'slcp-sp-group slcp-stats-danger';
    danger.className = "slcp-usage-reset";
    const resetBtn = document.createElement('button');
    resetBtn.className = 'slcp-action-btn slcp-sp-danger-btn';
    resetBtn.innerHTML = '<i class="fa-solid fa-trash" aria-hidden="true"></i><span>'+escHtml(t('Reset Statistics'))+'</span>';
    resetBtn.addEventListener('click', async () => {
        const ok = await showCustomDialog({ type:'confirm', title:t('Reset Statistics'), message:t('Delete ALL collected statistics permanently? This cannot be undone.'), delayConfirm:3 });
        if (!ok) return;
        requireCopilotData().stats = { g:{}, c:{}, ch:{} };
        saveCopilotData();
        renderStatsPane(container);
        copilotNotice.success(t('Statistics cleared.'), EXT_DISPLAY);
    });
    danger.appendChild(resetBtn);
    container.appendChild(danger);

    refreshStatCards(container);
    refreshStatsChart(container);
}

export function refreshStatCards(container) {
    const wrap = container.querySelector('#slcp-stats-cards');
    if (!wrap) return;
    const totals = getStatTotals(_statsState.scope, _statsState.period);
    wrap.innerHTML = '';
    _STAT_META.forEach((meta, idx) => {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = `slcp-stats-card${_statsState.metric === idx ? ' active' : ''}`;
        card.setAttribute('aria-pressed', String(_statsState.metric === idx));
        const label = document.createElement('span');
        label.className = 'slcp-stats-card-label';
        label.textContent = t(meta.label);
        const value = document.createElement('strong');
        value.className = 'slcp-stats-card-val';
        value.textContent = totals[idx].toLocaleString();
        card.append(label, value);
        card.addEventListener('click', () => {
            _statsState.metric = idx;
            container.querySelectorAll('.slcp-stats-card').forEach((c, i) => { c.classList.toggle('active', i === idx); c.setAttribute('aria-pressed', String(i === idx)); });
            refreshStatsChart(container);
        });
        wrap.appendChild(card);
    });
}

export function refreshStatsChart(container) {
    const wrap = container.querySelector('#slcp-stats-chart-wrap');
    if (!wrap) return;
    const buckets = getStatBuckets(_statsState.scope, _statsState.period);
    renderSVGChart(wrap, buckets, _statsState.metric, _STAT_META[_statsState.metric]);
}

export function renderSVGChart(container, buckets, metricIdx, meta) {
    container.replaceChildren();
    const vals = buckets.map(b => b.vals[metricIdx] || 0);
    if (!vals.some(v => v > 0)) {
        const note = document.createElement('p');
        note.className = 'slcp-usage-empty';
        note.textContent = t('No data for this metric in the selected period.');
        container.append(note);
        return;
    }
    const heading = document.createElement('div');
    heading.className = 'slcp-usage-chart-title';
    heading.textContent = t(meta.label);
    container.append(heading);
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 540 144');
    svg.setAttribute('class', 'slcp-usage-svg');
    svg.setAttribute('role', 'img');
    svg.setAttribute('aria-label', t(meta.label));
    const max = Math.max(...vals, 1);
    const step = 498 / Math.max(1, vals.length);
    const add = (tag, attrs, content) => {
        const node = document.createElementNS(ns, tag);
        for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
        if (content !== undefined) node.textContent = content;
        svg.append(node);
        return node;
    };
    add('line',{x1:30,y1:114,x2:528,y2:114,class:'slcp-usage-axis'});
    add('text',{x:26,y:12,'text-anchor':'end',class:'slcp-usage-label'},_fmtNum(max));
    add('text',{x:26,y:118,'text-anchor':'end',class:'slcp-usage-label'},'0');
    vals.forEach((v,i) => {
        const height = v / max * 100;
        const rect = add('rect',{x:30+i*step+step*.13,y:114-height,width:Math.max(1,step*.74),height,rx:2,class:'slcp-usage-bar'});
        const title = document.createElementNS(ns,'title');
        title.textContent = t(buckets[i].label)+': '+v.toLocaleString();
        rect.append(title);
    });
    const labelStep=Math.max(1, Math.ceil(vals.length/6));
    buckets.forEach((b,i) => { if(i%labelStep===0||i===buckets.length-1) add('text',{x:30+(i+.5)*step,y:135,'text-anchor':'middle',class:'slcp-usage-label'},t(b.label)); });
    container.append(svg);
}
