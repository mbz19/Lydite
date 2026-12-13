/**
 * Renders a post body at build time. `.mdx` and `.md` go through MDX (md uses plain-Markdown mode, so no JSX);
 * `.html` (uploaded newsletters) goes through rehype-sanitize with a strict allow-list. Never put HTML into
 * an .mdx file: MDX compiles HTML as JSX and pasted email HTML breaks the build.
 */
import { compileMDX } from 'next-mdx-remote/rsc';
import remarkGfm from 'remark-gfm';
import rehypeSlug from 'rehype-slug';
import { unified } from 'unified';
import rehypeParse from 'rehype-parse';
import rehypeSanitize, { defaultSchema, type Options as SanitizeSchema } from 'rehype-sanitize';
import rehypeStringify from 'rehype-stringify';
import { visit, SKIP } from 'unist-util-visit';
import type { Root, Element } from 'hast';
import type { Post } from './data';
import { withBase } from './basePath';

const ALLOWED_TAGS = [
  'p',
  'h2',
  'h3',
  'h4',
  'a',
  'strong',
  'em',
  'ul',
  'ol',
  'li',
  'blockquote',
  'img',
  'figure',
  'figcaption',
  'table',
  'thead',
  'tbody',
  'tfoot',
  'tr',
  'th',
  'td',
  'caption',
  'hr',
  'br',
];

export const HTML_POST_SCHEMA: SanitizeSchema = {
  ...defaultSchema,
  tagNames: ALLOWED_TAGS,
  attributes: {
    a: ['href', 'title'],
    img: ['src', 'alt', 'width', 'height', 'title'],
    th: ['colSpan', 'rowSpan', 'scope'],
    td: ['colSpan', 'rowSpan'],
  },
  protocols: { href: ['http', 'https', 'mailto'], src: ['http', 'https'] },
  // Drop the contents of these entirely, not just the tags.
  strip: ['script', 'style', 'iframe', 'form', 'noscript', 'object', 'embed', 'template', 'head', 'title'],
  clobberPrefix: '',
};

/** Removes 1×1 (or smaller) tracking pixels and images hidden by size before sanitizing. */
function rehypeStripTrackingPixels() {
  return (tree: Root) => {
    visit(tree, 'element', (node: Element, index, parent) => {
      if (node.tagName !== 'img' || !parent || index === undefined) return;
      const w = Number(node.properties?.width ?? NaN);
      const h = Number(node.properties?.height ?? NaN);
      const style = String(node.properties?.style ?? '');
      const tiny =
        (w <= 1 && !Number.isNaN(w)) ||
        (h <= 1 && !Number.isNaN(h)) ||
        /(width|height)\s*:\s*[01]px/.test(style) ||
        /display\s*:\s*none/.test(style);
      if (tiny) {
        parent.children.splice(index, 1);
        return [SKIP, index];
      }
    });
  };
}

export async function sanitizeHtml(html: string): Promise<string> {
  const file = await unified()
    .use(rehypeParse, { fragment: true })
    .use(rehypeStripTrackingPixels)
    .use(rehypeSanitize, HTML_POST_SCHEMA)
    .use(rehypeStringify)
    .process(html);
  return String(file);
}

const components = {
  // Tables scroll on small screens.
  table: (props: React.ComponentProps<'table'>) => (
    <div className="overflow-x-auto">
      <table {...props} />
    </div>
  ),
  a: ({ href = '', ...props }: React.ComponentProps<'a'>) =>
    /^https?:\/\//.test(href) ? (
      <a href={href} target="_blank" rel="noopener noreferrer" {...props} />
    ) : (
      <a href={withBase(href)} {...props} />
    ),
  // eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text
  img: ({ src, ...props }: React.ComponentProps<'img'>) => (
    <img src={typeof src === 'string' ? withBase(src) : src} {...props} />
  ),
};

export async function renderPostBody(post: Post): Promise<React.ReactNode> {
  if (post.format === 'html') {
    const clean = await sanitizeHtml(post.source);
    return <div dangerouslySetInnerHTML={{ __html: clean }} />;
  }
  const { content } = await compileMDX({
    source: post.source,
    components,
    options: {
      mdxOptions: {
        format: post.format === 'md' ? 'md' : 'mdx',
        remarkPlugins: [remarkGfm],
        rehypePlugins: [rehypeSlug],
      },
    },
  });
  return content;
}
