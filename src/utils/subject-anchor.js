// Only the initial subject may differ. Return actual source offsets.
export function subjectHits(source, query) {
    const parts = query.trim().match(/^([“"'‘(「『]*)(\S+)\s+(.+)$/su);
    if (!parts) return [];
    const [, prefix, name, rest] = parts;
    if (!/[\p{L}\p{N}]{2}/u.test(rest)) return [];
    let subjects;
    if (/^(그|그녀|그들|그녀들|그것|그분|나|내|너|네|우리|누군가|누구)(이|가|은|는)$/u.test(name)) return [];
    if (/^[가-힣A-Za-z]{2,24}[이가]$/u.test(name)) subjects = '그가|그녀가|그들이|그녀들이';
    else if (/^[가-힣A-Za-z]{2,24}[은는]$/u.test(name)) subjects = '그는|그녀는|그들은|그녀들은';
    else if (/^[A-Z][a-zA-Z'-]{2,30}$/.test(name) && !/^(He|She|They|You|The|His|Her|Their|We|It)$/.test(name) && /\s/u.test(rest))
        subjects = 'He|She|They|he|she|they';
    else return [];
    const escape = s => s.replace(/[.*+?^$}{()|[\]\\]/g, '\\$&');
    const pattern = escape(prefix) + '(?:' + subjects + ')\\s+' + rest.split(/\s+/u).map(escape).join('\\s+');
    const hits = [];
    for (const match of source.matchAll(new RegExp('(?<![\\p{L}\\p{N}_])' + pattern, 'gu'))) {
        hits.push({start: match.index, end: match.index + match[0].length});
        if (hits.length > 1) break;
    }
    return hits;
}
