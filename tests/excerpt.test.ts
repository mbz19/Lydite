import { describe, expect, it } from 'vitest';
import { countWords, makeExcerpt, plainText, splitSentences, stripLeadingHeadline } from '@/lib/excerpt';

const words = (n: number, w = 'word') => Array.from({ length: n }, () => w).join(' ');

describe('excerpt builder (headline mode)', () => {
  it('keeps a short description whole', () => {
    const d = 'The bank raised its savings rate to 4.10% from 3.85% for new and existing customers.';
    expect(makeExcerpt(d)).toBe(d);
  });

  it('cuts at a sentence boundary when one fits in 40 words', () => {
    const first = `First sentence has ${words(20)}.`;
    const second = `Second sentence has ${words(20)}.`;
    expect(makeExcerpt(`${first} ${second}`)).toBe(first);
  });

  it('does not treat a decimal point or a dollar figure as a sentence end', () => {
    expect(splitSentences('Rates rose to 4.10% from 3.85%. It costs $1.4 billion. Done.')).toEqual([
      'Rates rose to 4.10% from 3.85%.',
      'It costs $1.4 billion.',
      'Done.',
    ]);
  });

  it('drops a leading copy of the headline (feeds that open the description with it)', () => {
    const h = 'Comptroller Statement on Modernizing the Capital Framework';
    const body = 'The Comptroller issued a statement today on the final rule for banks of all sizes.';
    expect(makeExcerpt(`${h} WASHINGTON - ${body}`, h)).toBe(`WASHINGTON - ${body}`);
    expect(makeExcerpt(`${h.toUpperCase()}: ${body}`, h)).toBe(body);
    expect(makeExcerpt(h, h)).toBe('');
    expect(stripLeadingHeadline(`${h} rules take effect`, `${h} Today`)).toBe(`${h} rules take effect`);
    expect(makeExcerpt(`${h} ${body}`)).toBe(`${h} ${body}`.split(/(?<=\.)\s/)[0]);
  });

  it('falls back to a word boundary with "…" when the first sentence is too long', () => {
    const out = makeExcerpt(`${words(60)}.`);
    expect(out.endsWith('…')).toBe(true);
    expect(countWords(out)).toBe(40);
    expect(out).toBe(`${words(40)}…`);
  });

  it('never exceeds 320 characters', () => {
    const out = makeExcerpt(words(39, 'extraordinarily'));
    expect(out.length).toBeLessThanOrEqual(320);
    expect(out.endsWith('…')).toBe(true);
  });

  it('returns nothing (headline only) under 8 words', () => {
    expect(makeExcerpt('Read the latest from our newsroom.')).toBe('');
    expect(makeExcerpt('')).toBe('');
  });

  it('strips HTML and entities, and drops feed boilerplate', () => {
    expect(plainText('<p>Fees &amp; rates <b>rise</b>&nbsp;again.</p>')).toBe('Fees & rates rise again.');
    const feed =
      '<p>The agency proposed a rule that would cap late fees on credit cards for large issuers.</p>' +
      '<p>The post <a href="#">Agency proposes late-fee cap</a> appeared first on Example News.</p>';
    expect(makeExcerpt(feed)).toBe(
      'The agency proposed a rule that would cap late fees on credit cards for large issuers.',
    );
    expect(
      makeExcerpt('The agency proposed a rule that would cap late fees on credit cards. Read more »'),
    ).toBe('The agency proposed a rule that would cap late fees on credit cards.');
    expect(
      makeExcerpt('By Jane Doe | The agency proposed a rule that would cap late fees on credit cards.'),
    ).toBe('The agency proposed a rule that would cap late fees on credit cards.');
    // No separator: not treated as a byline, nothing is dropped.
    expect(plainText('By Tuesday The agency will decide.')).toBe('By Tuesday The agency will decide.');
  });
});
