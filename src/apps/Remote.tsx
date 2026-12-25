import { useEffect, useRef, useState } from 'react';

const STORE_KEY = 'zlinux.opencode.v1';

/** Where the user last connected, so the next open goes straight in. */
export type RemoteTarget = { url: string; savedAt: number };

export function loadTarget(): RemoteTarget | null {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as RemoteTarget;
    return parsed && typeof parsed.url === 'string' && parsed.url ? parsed : null;
  } catch {
    return null;
  }
}

export function saveTarget(url: string) {
  localStorage.setItem(STORE_KEY, JSON.stringify({ url, savedAt: Date.now() }));
}

export function clearTarget() {
  localStorage.removeItem(STORE_KEY);
}

/** Accept a pairing link, a bare address, or an address with a trailing slash. */
export function normalize(input: string): string | null {
  const text = input.trim();
  if (!text) return null;
  try {
    const u = new URL(text.includes('://') ? text : 'https://' + text);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    return u.toString();
  } catch {
    return null;
  }
}

const DESKTOP_W = 1440;
const DESKTOP_H = 900;

/**
 * The OpenCode Web UI from a real 64-bit Linux machine (GitHub Codespaces or a tunnel),
 * drawn as a desktop window. On a phone the window is scaled down, so the layout stays wide.
 */
export function Remote({ onClose }: { onClose?: () => void }) {
  const [saved, setSaved] = useState<string | null>(() => loadTarget()?.url ?? null);
  const [draft, setDraft] = useState('');
  const [url, setUrl] = useState<string | null>(() => loadTarget()?.url ?? null);
  const [bad, setBad] = useState('');
  const [loaded, setLoaded] = useState(false);
  const [slow, setSlow] = useState(false);
  const [nonce, setNonce] = useState(0);
  const wrap = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState(0.3);
  const [zoom, setZoom] = useState(0);
  const [fitMode, setFitMode] = useState(true);
  const scale = fitMode ? fit : zoom || 1;

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    const measure = () => setFit(Math.min(1, el.clientWidth / DESKTOP_W));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [url]);

  // If the server does not answer in 20 s, say so and offer a retry.
  useEffect(() => {
    if (!url) return;
    setLoaded(false);
    setSlow(false);
    const t = window.setTimeout(() => setSlow(true), 20000);
    return () => window.clearTimeout(t);
  }, [url, nonce]);

  const open = (raw: string) => {
    const clean = normalize(raw);
    if (!clean) {
      setBad('That does not look like a web address. It must start with https://');
      return;
    }
    setBad('');
    saveTarget(clean);
    setSaved(clean);
    setUrl(clean);
    setNonce((n) => n + 1);
  };

  const connect = () => open(draft);

  const disconnect = () => {
    clearTarget();
    setSaved(null);
    setUrl(null);
    setLoaded(false);
  };

  if (!url) {
    return (
      <div className="page">
        <h2>OpenCode</h2>
        <p className="hint">
          OpenCode runs on a real 64-bit Linux machine (a GitHub Codespace). This screen connects to it. Your files and
          renders stay on your own device; nothing is stored by us.
        </p>

        <div className="card">
          <label>Server address or pairing link</label>
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="https://xxxx-4096.app.github.dev  or  https://.../auth/connect/..."
            autoComplete="off"
            spellCheck={false}
          />
          <div className="row" style={{ marginTop: 10 }}>
            <button className="primary" onClick={connect} disabled={!draft.trim()}>
              Open OpenCode
            </button>
            {saved && <button onClick={() => open(saved)}>Use last address</button>}
          </div>
          {bad && (
            <div className="hint" style={{ marginTop: 8, color: '#ff6b6b' }}>
              {bad}
            </div>
          )}
        </div>

        <div className="card">
          <h3 style={{ marginTop: 0 }}>How to connect from a phone</h3>
          <ol className="hint" style={{ paddingLeft: 18 }}>
            <li>On a computer, open the z-linux repo on GitHub and press Code, then Codespaces, then Create.</li>
            <li>Wait for the Codespace to install OpenCode 2.6.7 and start the server on port 4096.</li>
            <li>In the Ports tab, set the 4096 port visibility to Public.</li>
            <li>In the Codespace terminal run: opencode pair</li>
            <li>Copy the printed link that starts with https and paste it above.</li>
          </ol>
          <p className="hint">
            The first pairing link signs you in and expires in 5 minutes. After that the saved address opens straight in.
            If the Codespace is asleep, start it again on GitHub and press Retry.
          </p>
        </div>
      </div>
    );
  }

  const pageHeight = wrap.current ? Math.round(wrap.current.clientHeight / Math.max(scale, 0.1)) : DESKTOP_H;

  return (
    <div className="remote-window">
      <div className="remote-title">
        <span className="dots" aria-hidden>
          <i /> <i /> <i />
        </span>
        <span className="remote-addr mono">{url.replace(/^https?:\/\//, '').slice(0, 60)}</span>
        <div className="spacer" />
        <button
          className="ghost"
          title="Zoom out"
          onClick={() => {
            setZoom((z) => Math.max(fit, (fitMode ? fit : z) - 0.15));
            setFitMode(false);
          }}
        >
          −
        </button>
        <button
          className="ghost"
          title="Fit width"
          onClick={() => setFitMode(true)}
        >
          {Math.round(scale * 100)}%
        </button>
        <button
          className="ghost"
          title="Zoom in"
          onClick={() => {
            setZoom((z) => Math.min(1.6, (fitMode ? fit : z) + 0.15));
            setFitMode(false);
          }}
        >
          +
        </button>
        <button className="ghost" onClick={() => setNonce((n) => n + 1)} title="Reload">
          ⟳
        </button>
        <button className="ghost" onClick={disconnect} title="Disconnect">
          ✕
        </button>
        {onClose && (
          <button className="ghost" onClick={onClose} title="Close window">
            ▁
          </button>
        )}
      </div>

      <div className={'remote-screen' + (scale > fit + 0.01 ? ' zoomed' : '')} ref={wrap}>
        <iframe
          key={nonce}
          title="OpenCode Web UI"
          src={url}
          onLoad={() => {
            setLoaded(true);
            setSlow(false);
          }}
          style={{
            width: DESKTOP_W,
            height: Math.max(DESKTOP_H, pageHeight),
            transform: `scale(${scale})`,
            transformOrigin: 'top left',
            border: 0,
            background: '#0b0f14',
          }}
        />
        {!loaded && (
          <div className="remote-note">
            <div>Connecting to the OpenCode server…</div>
            {slow && (
              <>
                <div className="hint" style={{ marginTop: 8 }}>
                  No answer yet. The Codespace may be asleep, or the address is wrong.
                </div>
                <div className="row" style={{ marginTop: 10, justifyContent: 'center' }}>
                  <button className="primary" onClick={() => setNonce((n) => n + 1)}>
                    Retry
                  </button>
                  <button onClick={disconnect}>Change address</button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
