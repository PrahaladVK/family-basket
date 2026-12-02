// Export / import of lists so the data can be backed up or moved to another app.
import { CATEGORIES, categoryById, guessCategory } from './categories.js';

const tsToISO = (t) => (t?.toDate ? t.toDate().toISOString() : t ? new Date(t).toISOString() : '');

function cell(v) {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // stop spreadsheets treating text as formulas
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCSV(lists, items) {
  const listName = Object.fromEntries(lists.map((l) => [l.id, l.name]));
  const rows = [['list', 'item', 'quantity', 'note', 'category', 'status', 'added_by', 'added_at']];
  for (const it of items) {
    rows.push([
      listName[it.listId] || '', it.name, it.qty || '', it.note || '', categoryById(it.category).label,
      it.done ? 'bought' : 'to buy', it.addedByName || '', tsToISO(it.createdAt),
    ]);
  }
  // BOM so Excel opens non-English text (e.g. Tamil, Hindi) correctly.
  return '﻿' + rows.map((r) => r.map(cell).join(',')).join('\r\n');
}

export function toJSON(family, lists, items) {
  return JSON.stringify({
    format: 'family-basket',
    version: 1,
    exportedAt: new Date().toISOString(),
    family: { name: family?.name || '' },
    lists: lists.map((l) => ({
      name: l.name,
      items: items.filter((i) => i.listId === l.id).map((i) => ({
        name: i.name, qty: i.qty || '', note: i.note || '', category: i.category || 'other',
        done: !!i.done, addedBy: i.addedByName || '', addedAt: tsToISO(i.createdAt),
      })),
    })),
  }, null, 2);
}

export function toText(listName, items, emptyText = '(nothing to buy)') {
  const open = items.filter((i) => !i.done);
  const lines = open.map((i) => `• ${i.name}${i.qty ? ` — ${i.qty}` : ''}${i.note ? ` (${i.note})` : ''}`);
  return `🛒 ${listName}\n${lines.join('\n') || '(nothing to buy)'}`;
}

function parseCSV(text) {
  const rows = []; let row = [], field = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') q = false;
      else field += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); rows.push(row); row = []; field = '';
    } else field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.some((v) => v.trim()));
}

const catFromLabel = (v) => {
  const s = String(v || '').trim().toLowerCase();
  const hit = CATEGORIES.find((c) => c.id === s || c.label.toLowerCase() === s);
  return hit?.id;
};
const unquote = (s) => String(s ?? '').replace(/^'(?=[=+\-@])/, '').trim();
const clip = (s, n) => String(s ?? '').slice(0, n);

/** Returns { lists: [{ name, items: [{ name, qty, note, category, done }] }] } */
export function parseImport(text, fileName = '', fallbackList = 'Imported') {
  text = text.replace(/^﻿/, '');
  const ext = fileName.split('.').pop().toLowerCase();
  const trimmed = text.trim();

  if (ext === 'json' || trimmed.startsWith('{') || trimmed.startsWith('[')) {
    const data = JSON.parse(trimmed);
    const lists = Array.isArray(data) ? [{ name: fallbackList, items: data }] : data.lists || [];
    return {
      lists: lists.map((l) => ({
        name: clip(l.name || fallbackList, 40),
        items: (l.items || []).map((i) => (typeof i === 'string' ? { name: i } : i)).filter((i) => i?.name).map((i) => ({
          name: clip(i.name, 120), qty: clip(i.qty, 40), note: clip(i.note, 300),
          category: catFromLabel(i.category) || guessCategory(i.name), done: !!i.done,
        })),
      })),
    };
  }

  const rows = parseCSV(text);
  const header = rows[0]?.map((h) => h.trim().toLowerCase()) || [];
  const col = (...names) => header.findIndex((h) => names.includes(h));
  const iItem = col('item', 'name', 'product', 'title');

  if (ext === 'csv' && iItem >= 0) {
    const iList = col('list', 'list name'), iQty = col('quantity', 'qty', 'amount');
    const iNote = col('note', 'notes', 'comment'), iCat = col('category', 'aisle'), iStatus = col('status', 'done', 'bought');
    const byName = new Map();
    for (const r of rows.slice(1)) {
      const name = unquote(r[iItem]);
      if (!name) continue;
      const listName = clip(unquote(r[iList]) || fallbackList, 40);
      if (!byName.has(listName)) byName.set(listName, []);
      const status = String(r[iStatus] ?? '').toLowerCase();
      byName.get(listName).push({
        name: clip(name, 120), qty: clip(unquote(r[iQty]), 40), note: clip(unquote(r[iNote]), 300),
        category: catFromLabel(r[iCat]) || guessCategory(name),
        done: ['bought', 'done', 'true', 'yes', '1', 'x'].includes(status),
      });
    }
    return { lists: [...byName].map(([name, items]) => ({ name, items })) };
  }

  // Plain text (e.g. copied from Google Keep or WhatsApp): one item per line.
  const items = text.split(/\r?\n/)
    .map((l) => l.replace(/^\s*(?:[-*•▢☐☑✓✔]|\[[ xX]?\]|\d+[.)])\s*/, '').trim())
    .filter(Boolean)
    .map((name) => ({ name: clip(name, 120), qty: '', note: '', category: guessCategory(name), done: false }));
  return { lists: [{ name: fallbackList, items }] };
}

/** Saves a file: share sheet on phones (Save to Files / Drive / WhatsApp), download elsewhere. */
export async function saveFile(name, mime, content) {
  const file = new File([content], name, { type: mime });
  const touch = matchMedia('(pointer: coarse)').matches;
  if (touch && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], title: name }); return; }
    catch (e) { if (e.name === 'AbortError') return; }
  }
  const url = URL.createObjectURL(file);
  const a = Object.assign(document.createElement('a'), { href: url, download: name });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}
