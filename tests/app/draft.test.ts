import { afterEach, expect, it, vi } from 'vitest';
import { appLink, HANDOFF_SCRIPT, takeDraft } from '../../src/lib/handoff';

afterEach(() => vi.unstubAllGlobals());

/** Opens a landing-page link in the app, as the script in its head does. */
function open(link: string) {
  const url = new URL(link, 'https://app.berthwise.in');
  const store = new Map<string, string>();
  const classes: string[] = [];
  vi.stubGlobal('location', url);
  vi.stubGlobal('history', { replaceState: (_: unknown, __: string, to: string) => { url.href = new URL(to, url).href; } });
  vi.stubGlobal('document', { documentElement: { classList: { add: (name: string) => classes.push(name) } } });
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });
  new Function(HANDOFF_SCRIPT)();
  return { address: url.pathname + url.search + url.hash, covered: classes.includes('is-handoff') };
}

it('carries one landing-page question to the new-chat screen on another origin, then forgets it', () => {
  expect(open(appLink('/login?tab=signup', { cover: true, draft: '  Port dues & towage for 30,000 GRT + 48h?  ' }))).toEqual({ address: '/login?tab=signup', covered: true });
  expect(takeDraft()).toBe('Port dues & towage for 30,000 GRT + 48h?');
  expect(takeDraft()).toBe('');
  open(appLink('/dashboard', { draft: 'x'.repeat(5000) }));
  expect(takeDraft()).toHaveLength(4000);
  expect(open('/reset-password#token=abc')).toEqual({ address: '/reset-password#token=abc', covered: false });
});
