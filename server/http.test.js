import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { isSameOrigin } from './sameOrigin.js';
import { resolveStaticPath } from './staticFiles.js';

const ROOT = path.resolve('dist');

describe('resolveStaticPath', () => {
  it('serves the index page and assets', () => {
    expect(resolveStaticPath(ROOT, '/')).toBe(path.join(ROOT, 'index.html'));
    expect(resolveStaticPath(ROOT, '/assets/a.js')).toBe(path.join(ROOT, 'assets', 'a.js'));
  });

  it('never leaves the root', () => {
    expect(resolveStaticPath(ROOT, '/%2e%2e/package.json')).toBeNull();
    expect(resolveStaticPath(ROOT, '/..%5cpackage.json')?.startsWith(ROOT + path.sep) ?? true).toBe(true);
    expect(resolveStaticPath(ROOT, '/%')).toBeNull();
  });
});

describe('isSameOrigin', () => {
  it('rejects WebSocket connections opened by other sites', () => {
    expect(isSameOrigin({ origin: 'http://localhost:4000', host: 'localhost:4000' })).toBe(true);
    expect(isSameOrigin({ origin: 'https://evil.example', host: 'localhost:4000' })).toBe(false);
    expect(isSameOrigin({ origin: 'null', host: 'localhost:4000' })).toBe(false);
  });
});
