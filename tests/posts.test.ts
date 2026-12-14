import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { loadPosts } from '@/lib/data';
import { sanitizeHtml } from '@/lib/postBody';

describe('post loader', () => {
  it('reads .mdx, .md and .html (+ .yml sidecar) posts', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lydite-posts-'));
    fs.writeFileSync(
      path.join(dir, 'a.mdx'),
      '---\ntitle: A\ndek: d\ndate: 2026-12-01\nslug: a\ncover: /x.svg\ntopics: [fintech]\n---\nHello **mdx**',
    );
    fs.writeFileSync(
      path.join(dir, 'b.md'),
      '---\ntitle: B\ndek: d\ndate: 2026-12-02\nslug: b\ncover: /x.svg\ntopics: []\ndraft: true\n---\nHello md',
    );
    fs.writeFileSync(path.join(dir, 'c.html'), '<p>Hello <b>html</b></p>');
    fs.writeFileSync(
      path.join(dir, 'c.yml'),
      'title: C\ndek: d\ndate: 2026-12-03\nslug: c\ncover: /x.svg\ntopics: []',
    );
    const posts = loadPosts(dir);
    expect(posts.map((p) => [p.frontmatter.slug, p.format])).toEqual([
      ['c', 'html'],
      ['b', 'md'],
      ['a', 'mdx'],
    ]);
    expect(posts.find((p) => p.frontmatter.slug === 'b')!.frontmatter.draft).toBe(true);
  });

  it('fails on an HTML post without its .yml sidecar', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lydite-posts-'));
    fs.writeFileSync(path.join(dir, 'x.html'), '<p>x</p>');
    expect(() => loadPosts(dir)).toThrow(/sidecar/);
  });
});

describe('sanitizeHtml (uploaded newsletters)', () => {
  it('keeps the allow-list and strips scripts, iframes, styles, forms, handlers and tracking pixels', async () => {
    const dirty = `
      <style>p{color:red}</style><script>alert(1)</script>
      <h2 class="x" style="color:red">Title</h2>
      <p onclick="evil()">Hi <a href="javascript:alert(1)">bad</a> <a href="https://ok.com">ok</a></p>
      <iframe src="https://x.com"></iframe>
      <form action="/x"><input name="a"></form>
      <img src="https://t.example/p.gif" width="1" height="1">
      <img src="https://cdn.example/chart.png" alt="Chart" width="600" height="300">
      <table><tr><td>1</td></tr></table><div><span>kept text</span></div>`;
    const clean = await sanitizeHtml(dirty);
    expect(clean).not.toMatch(
      /<script|alert\(1\)|<style|color:red|<iframe|<form|<input|onclick|javascript:|class=/,
    );
    expect(clean).not.toContain('p.gif');
    expect(clean).toContain('<h2>Title</h2>');
    expect(clean).toContain('<a href="https://ok.com">ok</a>');
    expect(clean).toContain('chart.png');
    expect(clean).toContain('<td>1</td>');
    expect(clean).toContain('kept text');
  });
});

describe('drafts', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });
  it('are excluded from production builds', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.resetModules();
    const data = await import('@/lib/data');
    expect(data.getPosts().some((p) => p.frontmatter.draft)).toBe(false);
  });
  it('are included with SHOW_DRAFTS=1 (preview) and in dev', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    vi.stubEnv('SHOW_DRAFTS', '1');
    vi.resetModules();
    const data = await import('@/lib/data');
    // 3 seed drafts: why-lydite was retired in the AI-infrastructure pivot (Phase 3).
    expect(data.getPosts().filter((p) => p.frontmatter.draft)).toHaveLength(3);
  });
});
