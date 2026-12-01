/**
 * What a window or a page shows, as lines "label: value", so a question asked from it carries the figures on the screen (saved or not).
 * Secret fields are never read.
 */
const MAX_LINES = 80;
const MAX_LENGTH = 200;
const SECRET = /密码|密钥|口令|令牌|password|secret|token|api ?key|private/i;

const clean = (text: string | null | undefined) => (text || '').replace(/\s+/g, ' ').trim();

const CHOSEN = '.n-radio--checked, .n-radio-button--checked, [aria-pressed="true"], .n-checkbox--checked';
const CONTROLS = `${CHOSEN}, .n-base-selection, input, textarea, .n-switch, .n-radio, .n-checkbox, [aria-pressed]`;

/** what one control of a form holds */
function read(el: Element): string {
  if (el.matches(CHOSEN)) return clean(el.textContent);
  if (el.matches('.n-base-selection'))
    return el.querySelector('.n-base-selection-placeholder') ? '' : clean((el as HTMLElement).innerText);
  if (el.matches('.n-switch')) return el.classList.contains('n-switch--active') ? 'on' : 'off';
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    const inside = el.closest('.n-base-selection, .n-radio, .n-radio-button, .n-checkbox');
    return inside ? '' : clean(el.value);
  }
  return '';
}

/** the value a form item shows: what is typed or chosen in it */
export function valueOfItem(item: Element | null | undefined): string {
  if (!item) return '';
  const area = item.querySelector('.n-form-item-blank') ?? item;
  if (area.querySelector('input[type="password"]')) return '';
  const controls = area.querySelectorAll(CONTROLS);
  // plain text beside the label (a figure, a note) is read as it stands; a control gives what is chosen or typed, never its placeholder
  if (!controls.length) return clean((area as HTMLElement).innerText).slice(0, MAX_LENGTH);
  const found = Array.from(controls, read).filter(Boolean);
  return [...new Set(found)].join(' ').slice(0, MAX_LENGTH);
}

/** how the field of a form item is filled in, for the question about it: one of a choice, on or off, or typed */
export function variantOfItem(item: Element | null | undefined): 'switch' | 'choice' | undefined {
  const area = item?.querySelector('.n-form-item-blank');
  if (!area) return undefined;
  if (area.querySelector('[aria-pressed], .n-switch')) return 'switch';
  return area.querySelector('.n-base-selection') ? 'choice' : undefined;
}

export const labelOfItem = (item: Element | null | undefined) =>
  clean((item?.querySelector('.n-form-item-label') as HTMLElement | null)?.innerText).replace(/\s*\*$/, '');

/** the form items and table rows of an element, one line each */
export function windowFacts(root: Element | null | undefined): string[] {
  if (!root) return [];
  const lines: string[] = [];
  root.querySelectorAll('.n-form-item').forEach(item => {
    const label = labelOfItem(item);
    if (!label || SECRET.test(label)) return;
    lines.push(`${label}: ${valueOfItem(item) || '(empty)'}`);
  });
  root.querySelectorAll('table').forEach(table => {
    const heads = Array.from(table.querySelectorAll('thead th'), th => clean((th as HTMLElement).innerText));
    table.querySelectorAll('tbody tr').forEach(row => {
      const cells = Array.from(row.querySelectorAll('td'), (td, i) => {
        const text = clean((td as HTMLElement).innerText);
        // the column of the buttons says nothing about the row
        if (!text || td.classList.contains('n-data-table-td--fixed-right') || SECRET.test(heads[i] || '')) return '';
        return heads[i] ? `${heads[i]}=${text}` : text;
      });
      const line = cells.filter(Boolean).join(' | ');
      if (line) lines.push(line);
    });
  });
  return lines.slice(0, MAX_LINES).map(line => line.slice(0, MAX_LENGTH));
}
