import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

function getFoucScriptHash(): `sha256-${string}` {
  const appHtml = readFileSync(resolve(import.meta.dirname, 'src/app.html'), 'utf-8');
  const match = appHtml.match(/<script id="fouc-boot">([\s\S]*?)<\/script>/);
  if (!match?.[1]) {
    throw new Error('Missing <script id="fouc-boot"> in src/app.html');
  }
  const digest = createHash('sha256').update(match[1], 'utf-8').digest('base64');
  return `sha256-${digest}`;
}

export default defineConfig({
  build: {
    assetsInlineLimit: 0
  },
  plugins: [
    sveltekit({
      adapter: adapter({
        pages: 'build',
        assets: 'build',
        fallback: undefined,
        precompress: false,
        strict: true
      }),
      paths: {
        origin: 'https://ademkrks.dev'
      },
      prerender: {
        handleUnseenRoutes({ routes }) {
          const allowedEmptyDynamic = new Set(['/notes/[slug]', '/tr/notes/[slug]']);
          const unexpected = routes.filter((r) => !allowedEmptyDynamic.has(r));
          if (unexpected.length > 0) {
            throw new Error(`Unexpected unseen prerender routes: ${unexpected.join(', ')}`);
          }
        }
      },
      csp: {
        mode: 'hash',
        directives: {
          'default-src': ['self'],
          'script-src': ['self', getFoucScriptHash()],
          'style-src': ['self', 'unsafe-inline'],
          'font-src': ['self'],
          'img-src': ['self', 'data:'],
          'connect-src': ['self', 'https://formspree.io'],
          'frame-src': ['self'],
          'base-uri': ['self'],
          'form-action': ['self', 'https://formspree.io'],
          'object-src': ['none']
        }
      }
    })
  ]
});
