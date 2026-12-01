/**
 * Reads a message back through the format it was written with: the verbs of a Go format (%s, %d, %q, %w, %.2f ...) match what stood there,
 * and the translation puts it into {1}, {2}, ...
 */
export type Match = (text: string) => string[] | null;

const VERB = /(%%|%[-+#0-9.*]*[a-zA-Z])/;
const NUMBER = /^%[-+#0-9.*]*[dfeg]$/;

const escape = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** a matcher of the whole message, and how many of its characters are fixed words (a format with few of them matches almost anything) */
export function formatMatcher(format: string): { match: Match; fixed: number } {
  let source = '';
  let fixed = 0;
  for (const part of format.split(VERB)) {
    if (part === '%%') {
      source += '%';
    } else if (VERB.test(part) && part.startsWith('%')) {
      source += NUMBER.test(part) ? '(-?[\\d.]+(?:e[-+]?\\d+)?)' : '([\\s\\S]*?)';
    } else {
      source += escape(part);
      fixed += part.trim().length;
    }
  }
  const pattern = new RegExp(`^${source}$`);
  return {
    match: text => pattern.exec(text)?.slice(1) ?? null,
    fixed
  };
}

/** the translation of a message by the first format that reads it, the ones with the most fixed words first */
export function templateTranslator(templates: [string, string][], inner: (captured: string) => string) {
  const compiled = templates
    .map(([format, words]) => ({ ...formatMatcher(format.trim()), words: words.trim() }))
    .filter(item => item.fixed >= 4)
    .sort((a, b) => b.fixed - a.fixed);
  return (text: string): string | null => {
    for (const { match, words } of compiled) {
      const found = match(text);
      if (found)
        return words.replace(/\{(\d)\}/g, (all, n) => (found[n - 1] === undefined ? all : inner(found[n - 1])));
    }
    return null;
  };
}
