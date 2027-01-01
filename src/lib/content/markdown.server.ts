import createDOMPurify from 'dompurify';
import { JSDOM } from 'jsdom';
import { marked, Renderer } from 'marked';
import { isSafeHref } from '#lib/validation/url.ts';

const ALLOWED_TAGS = [
  'p',
  'br',
  'strong',
  'em',
  'code',
  'pre',
  'span',
  'ul',
  'ol',
  'li',
  'h2',
  'h3',
  'h4',
  'blockquote',
  'a',
  'hr',
  'table',
  'thead',
  'tbody',
  'tr',
  'th',
  'td',
  'figure',
  'figcaption'
];

const ALLOWED_ATTR = ['href', 'title', 'target', 'rel', 'class'];
const ALLOWED_CLASS_REGEX = /^(tok-(?:kw|str|num|com|type)|language-[a-z0-9-]+|code-block)$/;

function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

const TOKEN_PATTERN =
  /(\/\/[^\n]*|\/\*[\s\S]*?\*\/|#[^\n]*)|("(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|`(?:\\.|[^`\\])*`)|\b(const|let|var|function|return|async|await|import|export|from|type|interface|class|extends|if|else|for|while|switch|case|break|continue|try|catch|finally|throw|new|def|pass|with|as|in|not|and|or|None|True|False|SELECT|FROM|WHERE|JOIN|GROUP|BY|ORDER|CREATE|TABLE|INSERT|INTO|VALUES|null|true|false|undefined)\b|\b(\d+(?:\.\d+)?)\b|\b([A-Z][A-Za-z0-9_]{2,})\b/g;

/**
 * Lightweight, zero-dependency, deterministic build-time syntax highlighter.
 * Produces strictly escaped HTML with allowlisted `tok-*` classes (subsequently sanitized by DOMPurify).
 */
export function highlightCodeTokens(code: string): string {
  let out = '';
  let lastIdx = 0;

  for (const match of code.matchAll(TOKEN_PATTERN)) {
    const idx = match.index ?? 0;
    if (idx > lastIdx) {
      out += escapeHtml(code.slice(lastIdx, idx));
    }
    const full = match[0];
    const escaped = escapeHtml(full);
    if (match[1]) {
      out += `<span class="tok-com">${escaped}</span>`;
    } else if (match[2]) {
      out += `<span class="tok-str">${escaped}</span>`;
    } else if (match[3]) {
      out += `<span class="tok-kw">${escaped}</span>`;
    } else if (match[4]) {
      out += `<span class="tok-num">${escaped}</span>`;
    } else if (match[5]) {
      out += `<span class="tok-type">${escaped}</span>`;
    } else {
      out += escaped;
    }
    lastIdx = idx + full.length;
  }

  if (lastIdx < code.length) {
    out += escapeHtml(code.slice(lastIdx));
  }
  return out;
}

const safeRenderer = new Renderer();
safeRenderer.code = ({ text, lang }) => {
  const safeLang = (lang ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9-]/g, '');
  const langClass = safeLang ? `language-${safeLang}` : 'code-block';
  const highlighted = highlightCodeTokens(text);
  return `<pre class="code-block"><code class="${langClass}">${highlighted}</code></pre>\n`;
};

let purifier: ReturnType<typeof createDOMPurify> | null = null;

function getPurifier(): ReturnType<typeof createDOMPurify> {
  if (purifier) return purifier;
  const { window } = new JSDOM('');
  const instance = createDOMPurify(window);

  instance.addHook('afterSanitizeAttributes', (node) => {
    if (node.tagName === 'A') {
      const href = node.getAttribute('href') ?? '';
      if (!isSafeHref(href)) {
        node.removeAttribute('href');
        node.removeAttribute('target');
        node.removeAttribute('rel');
        return;
      }
      if (href.startsWith('http://') || href.startsWith('https://')) {
        node.setAttribute('target', '_blank');
        node.setAttribute('rel', 'noopener noreferrer');
      }
    }

    const cls = node.getAttribute('class');
    if (cls !== null) {
      const safeClasses = cls.split(/\s+/).filter((token) => ALLOWED_CLASS_REGEX.test(token));
      if (safeClasses.length > 0) {
        node.setAttribute('class', safeClasses.join(' '));
      } else {
        node.removeAttribute('class');
      }
    }
  });

  purifier = instance;
  return purifier;
}

/**
 * Renders and sanitizes Markdown strictly in Node.js (build/prerender time).
 * Supports build-time syntax-highlighted code blocks and tables while rejecting scripts,
 * inline event handlers, dangerous tags, unallowlisted classes, and disallowed URL protocols.
 */
export function renderSafeMarkdown(markdown: string): string {
  const rawHtml = marked.parse(markdown, {
    async: false,
    gfm: true,
    breaks: false,
    renderer: safeRenderer
  });
  return getPurifier().sanitize(rawHtml, {
    ALLOWED_TAGS,
    ALLOWED_ATTR,
    ALLOW_DATA_ATTR: false,
    FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'embed', 'form', 'input'],
    FORBID_ATTR: ['style', 'onerror', 'onload', 'onclick', 'onmouseover']
  });
}
