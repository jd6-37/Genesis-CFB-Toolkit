// "A new version is ready" (user, 2026-11-30): the app is often left open (a home-screen app, a handheld that
// sleeps), and the service worker doesn't change between releases, so nothing told the player a newer build was
// live. The build writes /version.json (vite.config.ts); an open app reads it when it starts, when it comes back to
// the front and every 30 minutes, and shows a banner when it no longer matches. It never reloads by itself: an open
// window or a half-filled form would be lost. Offline the check fails quietly.
import { useEffect, useState } from 'react';
import { Button } from './index';

const BUILD = typeof __BUILD_ID__ === 'string' ? __BUILD_ID__ : '';
const EVERY = 30 * 60 * 1000;

/** True once a newer build is live than the one running (never in development). */
export function useNewVersion(): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!import.meta.env.PROD || !BUILD) return;
    let stop = false;
    const check = async () => {
      if (stop || document.visibilityState !== 'visible') return;
      try {
        const r = await fetch('/version.json', { cache: 'no-store' });
        if (!r.ok) return;
        const j = (await r.json()) as { build?: string };
        if (!stop && j.build && j.build !== BUILD) setReady(true);
      } catch { /* offline: try again later */ }
    };
    void check();
    const t = window.setInterval(check, EVERY);
    const vis = () => { if (document.visibilityState === 'visible') void check(); };
    document.addEventListener('visibilitychange', vis);
    return () => { stop = true; window.clearInterval(t); document.removeEventListener('visibilitychange', vis); };
  }, []);
  return ready;
}

/** The bar under the header: Reload, or hide it until the next check finds it again. */
export function UpdateBanner({ onReload = () => window.location.reload(), onHide }: { onReload?: () => void; onHide: () => void }) {
  return (
    <div className="ui-update" role="status">
      <p className="ui-update-text"><strong>A new version of the app is ready.</strong> Reload to get it.</p>
      <div className="ui-update-actions">
        <Button onClick={onReload}>Reload</Button>
        <Button variant="quiet" onClick={onHide} label="Hide until later">✕</Button>
      </div>
    </div>
  );
}

/** The banner while a newer build is live and it isn't hidden. */
export function UpdateNotice() {
  const ready = useNewVersion();
  const [hidden, setHidden] = useState(false);
  useEffect(() => {
    if (!hidden) return;
    const t = window.setTimeout(() => setHidden(false), EVERY);
    return () => window.clearTimeout(t);
  }, [hidden]);
  return ready && !hidden ? <UpdateBanner onHide={() => setHidden(true)} /> : null;
}
