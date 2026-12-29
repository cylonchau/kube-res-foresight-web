import { formatBytes, formatCores, formatDecimal } from './format.ts';
import { formatDateTime } from './date.ts';
import { looksLikeHtml, sanitizeAnswerHtml } from './safe-html.ts';
import { renderMiniMarkdown } from './mini-markdown.ts';

type Resource = 'cpu' | 'memory';

// Only interpret bare numbers inside the dashboard's request/limit, P95, request/limit layout.
function quantity(raw: string, resource: Resource) {
  const text = raw.trim();
  if (/^(?:-|—|N\/A|暂无)$/i.test(text)) return '—';
  const match = /^(\d+(?:\.\d+)?(?:e[+-]?\d+)?)\s*([a-zA-Z核字节]*)$/i.exec(text);
  if (!match) return null;
  const n = Number(match[1]);
  if (!Number.isFinite(n)) return null;
  const unit = match[2];
  if (resource === 'cpu') {
    if (!/^(?:mCPU|m|cores?|核)?$/i.test(unit)) return null;
    const cores = /^m/i.test(unit) ? n / 1000 : n;
    return cores > 0 && cores < 0.0005 ? '<1 mCPU' : formatCores(cores, 2);
  }
  if (/^(?:B|bytes?|字节)?$/i.test(unit)) return formatBytes(n, 1);
  if (/^[KMGTPE]i?B$/i.test(unit)) return formatDecimal(n, 1) + ' ' + unit;
  return null;
}

export function adviceAmounts(text: string, resource: Resource) {
  const groups = text.trim().split(/\s*[;；]\s*/);
  if (groups.length !== 3) return null;
  const values = groups.map(group => group.split(/\s*[/／]\s*/).map(v => quantity(v, resource)));
  if (values[0].length !== 2 || values[1].length !== 1 || values[2].length !== 2 || values.flat().includes(null))
    return null;
  return values.map(pair => pair.join(' / '));
}

export function adviceTime(text: string) {
  return text.replace(/\b\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z(?:\s*[(（]UTC[)）])?/g, raw => {
    const at = formatDateTime(raw.slice(0, raw.indexOf('Z') + 1));
    return at === '-' ? raw : at + ' (UTC+8)';
  });
}

function resourceOf(header: string): Resource | null {
  if (/^CPU\s*(?:[(（]\s*(?:核|cores?)\s*[)）])?$/i.test(header)) return 'cpu';
  if (/^(?:内存|memory)\s*(?:[(（]\s*(?:字节|bytes?|B)\s*[)）])?$/i.test(header)) return 'memory';
  return null;
}

/** Start from the normal sanitized answer. Derived elements only receive text, never model-provided markup. */
export function renderAdvice(text: string, labels: string[], originalFormat: string) {
  const template = document.createElement('template');
  template.innerHTML = looksLikeHtml(text) ? sanitizeAnswerHtml(text) : renderMiniMarkdown(text);
  const root = template.content;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!node.parentElement?.closest('pre,table')) node.nodeValue = adviceTime(node.nodeValue ?? '');
  }
  for (const table of Array.from(root.querySelectorAll('table'))) {
    const header = table.rows[0];
    if (!header) continue;
    const names = Array.from(header.cells, c => (c.textContent ?? '').trim());
    const rows = Array.from(table.rows).slice(1);
    if (
      !rows.length ||
      Array.from(table.querySelectorAll<HTMLTableCellElement>('td,th')).some(c => c.colSpan !== 1 || c.rowSpan !== 1)
    )
      continue;
    names.forEach((name, i) => {
      const resource = resourceOf(name);
      const replicas = /^(?:副本数?|replicas)$/i.test(name);
      if (!resource && !replicas) return;
      for (const row of rows) {
        const cell = row.cells[i];
        if (!cell || row.cells.length !== names.length) continue;
        const raw = (cell.textContent ?? '').trim();
        if (resource) {
          const amounts = adviceAmounts(raw, resource);
          if (!amounts) continue;
          cell.classList.add('quantities');
          cell.title = raw;
          cell.replaceChildren();
          amounts.forEach((value, index) => {
            const line = document.createElement('div');
            const label = document.createElement('span');
            label.textContent = labels[index];
            line.append(label, value);
            cell.append(line);
          });
        } else if (/^\d+\s*(?:→|->)\s*\d+$/.test(raw)) {
          cell.classList.add('replica-change');
          cell.textContent = raw.replace(/\s*(?:→|->)\s*/, ' → ');
        }
      }
      if (resource && rows.every(row => row.cells[i]?.classList.contains('quantities'))) {
        header.cells[i].textContent = name.split(/[（(]/)[0].trim() + ' · Requests / Limits';
      }
    });
    const note = table.previousElementSibling;
    if (
      table.querySelector('.quantities') &&
      note?.matches('p') &&
      note.textContent?.trim().startsWith('下表资源列格式')
    ) {
      const details = document.createElement('details');
      const summary = document.createElement('summary');
      summary.textContent = originalFormat;
      note.replaceWith(details);
      details.append(summary, note);
    }
    const wrap = document.createElement('div');
    wrap.className = 'report-table';
    table.replaceWith(wrap);
    wrap.append(table);
  }
  return template.innerHTML;
}
