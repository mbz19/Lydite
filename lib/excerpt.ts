/**
 * Excerpt builder (headline mode). The pipeline's Python port (RSS_PIPELINE §8h "Excerpt builder") must
 * behave the same way; tests/excerpt.test.ts pins the rules.
 *
 * Feed description → plain text → boilerplate dropped → a leading copy of the headline dropped → cut to ≤ 40 words
 * and ≤ 320 chars, at a sentence boundary where possible, otherwise at a word boundary with "…". Under 8 words → ''
 * (headline only).
 */
import { EXCERPT_MAX_CHARS, EXCERPT_MAX_WORDS } from './schema';

export const EXCERPT_MIN_WORDS = 8;

export function countWords(text: string): number {
  return text.trim() ? text.trim().split(/\s+/).length : 0;
}

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  rsquo: '’',
  lsquo: '‘',
  rdquo: '”',
  ldquo: '“',
  mdash: '—',
  ndash: '–',
  hellip: '…',
};

function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === '#') {
      const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

/** Feed boilerplate that is never part of the publisher's text. */
const BOILERPLATE: RegExp[] = [
  /\bThe post\b[\s\S]*?\bappeared first on\b[\s\S]*$/i,
  /\b(?:Read|Continue reading|Read the full story|Read more)\b[^.!?]*(?:…|\.\.\.|»|→)?\s*$/i,
  // A byline needs a separator after it ("By Jane Doe |", "By Jane Doe —"), so text is never eaten.
  /^\s*By [A-Z][\w.'-]*(?:(?: and | )[A-Z][\w.'-]*){0,4}\s*(?:[|—–:]|\s-\s)\s*/,
];

export function plainText(html: string): string {
  let s = html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>|<\/p>/gi, ' ')
    .replace(/<[^>]+>/g, ' ');
  s = decodeEntities(s).replace(/\s+/g, ' ').trim();
  for (const re of BOILERPLATE) s = s.replace(re, '').trim();
  return s;
}

/** Sentence ends: . ! ? (plus closing quotes/brackets) followed by whitespace and a capital or quote. */
export function splitSentences(text: string): string[] {
  return text.split(/(?<=[.!?]["”’)\]]*)\s+(?=["“‘(\[]?[A-Z0-9$])/).filter(Boolean);
}

const normHeadline = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/**
 * Some feeds start the description with the headline itself, with no period ("Comptroller Statement on X
 * WASHINGTON - …"), so the excerpt would repeat the headline. Drops the shortest run of leading words that equals
 * the headline (ignoring case and punctuation), then any separator after it.
 */
export function stripLeadingHeadline(text: string, headline: string): string {
  const h = normHeadline(headline);
  if (!h) return text;
  const words = text.split(' ');
  for (let i = 0; i < words.length; i++) {
    const prefix = normHeadline(words.slice(0, i + 1).join(' '));
    if (prefix === h)
      return words
        .slice(i + 1)
        .join(' ')
        .replace(/^[\s:|—–-]+/, '');
    if (prefix.length > h.length) break;
  }
  return text;
}

const fits = (s: string) => countWords(s) <= EXCERPT_MAX_WORDS && s.length <= EXCERPT_MAX_CHARS;

export function makeExcerpt(raw: string, headline = ''): string {
  const text = stripLeadingHeadline(plainText(raw), headline);
  if (!text) return '';
  if (fits(text)) return countWords(text) >= EXCERPT_MIN_WORDS ? text : '';

  // Whole sentences while they fit.
  const sentences = splitSentences(text);
  let out = '';
  for (const raw of sentences) {
    const next = (out ? out + ' ' : '') + raw.trim();
    if (!fits(next)) break;
    out = next;
  }
  // Otherwise cut at a word boundary and mark the cut.
  if (countWords(out) < EXCERPT_MIN_WORDS) {
    const words = text.split(/\s+/);
    out = '';
    for (const w of words) {
      const next = out ? `${out} ${w}` : w;
      if (countWords(next) > EXCERPT_MAX_WORDS || next.length + 1 > EXCERPT_MAX_CHARS) break;
      out = next;
    }
    out = out.replace(/[\s,;:–—-]+$/, '') + '…';
  }
  return countWords(out) >= EXCERPT_MIN_WORDS ? out : '';
}
