import { useCallback, useEffect, useRef, useState } from 'react';

/**
 * The cloud gate.
 *
 * The OpenCode machine is a real 64-bit Linux in his GitHub Codespace. The phone browser is only
 * the screen. This file signs in to GitHub, starts the Codespace, and shows the OpenCode web UI in
 * a desktop window. If the cloud is not usable, one button switches to device mode.
 */

const TOKEN_KEY = 'zlinux.gh.token.v1';
const CLIENT_KEY = 'zlinux.gh.client.v1';
const TARGET_KEY = 'zlinux.opencode.v1';
const MODE_KEY = 'zlinux.mode.v1';

const REPO_OWNER = 'zarifsharker4';
const REPO_NAME = 'z-linux';
const PORT = 4096;

type Phase = 'signin' | 'starting' | 'ready' | 'failed';

type Codespace = {
  name: string;
  state: string;
  repository?: { full_name?: string };
  web_url?: string;
};

const apiHeaders = (token: string) => ({
  authorization: 'Bearer ' + token,
  accept: 'application/vnd.github+json',
  'x-github-api-version': '2022-11-28',
});

async function api<T>(token: string, path: string, init?: RequestInit): Promise<T> {
  // GitHub must answer in 25 s, or we tell the user the network failed.
  const ac = new AbortController();
  const timer = setTimeout(() => ac.abort(), 25000);
  let res: Response;
  try {
    res = await fetch('https://api.github.com' + path, {
      ...init,
      signal: ac.signal,
      headers: { ...apiHeaders(token), ...(init?.headers || {}) },
    });
  } catch {
    const err = new Error('GitHub did not answer. Check your network, then press Retry.') as Error & { status?: number };
    err.status = 0;
    throw err;
  } finally {
    clearTimeout(timer);
  }
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    const err = new Error(`${res.status} ${text}`.slice(0, 300)) as Error & { status?: number };
    err.status = res.status;
    throw err;
  }
  return (await res.json()) as T;
}

/** Start the GitHub device flow. Needs the client id of a GitHub OAuth app (no secret). */
async function deviceStart(clientId: string) {
  const res = await fetch('https://github.com/login/device/code', {
    method: 'POST',
    headers: { accept: 'application/json', 'content-type': 'application/json' },
    body: JSON.stringify({ client_id: clientId, scope: 'codespace repo read:user' }),
  });
  return (await res.json()) as {
    device_code: string;
    user_code: string;
    verification_uri: string;
    interval: number;
    expires_in: number;
    error?: string;
  };
}

async function devicePoll(clientId: string, code: string) {
  const res = await fetch('https://github.com/login/oauth/access_token', {
    method: 'POST',
    headers: { accept: 'application/json', 'content-type': 'application/json' },
    body: JSON.stringify({ client_id: clientId, device_code: code, grant_type: 'urn:ietf:params:oauth:grant-type:device_code' }),
  });
  return (await res.json()) as { access_token?: string; error?: string };
}

function codespaceUrl(name: string) {
  return `https://${name}-${PORT}.app.github.dev/`;
}

async function reachable(url: string) {
  try {
    await fetch(url, { mode: 'no-cors', cache: 'no-store' });
    return true;
  } catch {
    return false;
  }
}

/** Plain words for the most common GitHub answers. */
function explain(err: unknown): string {
  const e = err as Error & { status?: number };
  const msg = String(e?.message || '');
  if (e?.status === 0) return msg;
  if (e?.status === 401) return 'GitHub did not accept the sign-in. Sign in again.';
  if (e?.status === 403 && /codespace/i.test(msg)) return 'GitHub said no to Codespaces for this account. Check that Codespaces is turned on.';
  if (e?.status === 402) return 'The free Codespace hours for this month are used up. GitHub asks for a paid plan or a wait until next month.';
  if (e?.status === 404) return 'GitHub could not find the Codespaces service for this account.';
  if (e?.status === 429) return 'GitHub is busy. Wait a minute and press Retry.';
  return msg || 'The cloud machine could not be started.';
}

export function CloudGate({ signedInName, onDevice }: { signedInName?: string; onDevice: () => void }) {
  const [phase, setPhase] = useState<Phase>('signin');
  const [token, setToken] = useState<string>(() => localStorage.getItem(TOKEN_KEY) || '');
  const [pat, setPat] = useState('');
  const [clientId, setClientId] = useState<string>(() => localStorage.getItem(CLIENT_KEY) || '');
  const [showDevice, setShowDevice] = useState(false);
  const [device, setDevice] = useState<{ code: string; url: string; userCode: string } | null>(null);
  const [user, setUser] = useState<string>(signedInName || '');
  const [status, setStatus] = useState('');
  const [error, setError] = useState<string>('');
  const [url, setUrl] = useState<string>(() => localStorage.getItem(TARGET_KEY) || '');
  const [hidden, setHidden] = useState<string>(() => localStorage.getItem(MODE_KEY) || '');
  const [scale, setScale] = useState(0.4);
  const wrapRef = useRef<HTMLDivElement>(null);

  // Fit the desktop window to the phone screen.
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const fit = () => setScale(Math.min(1, el.clientWidth / 1440));
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [phase, url, hidden]);

  const signOut = () => {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(TARGET_KEY);
    localStorage.removeItem(MODE_KEY);
    setToken('');
    setUser('');
    setUrl('');
    setHidden('');
    setPhase('signin');
    setStatus('');
    setError('');
  };

  const useDeviceMode = () => {
    localStorage.setItem(MODE_KEY, 'device');
    setHidden('device');
    onDevice();
  };

  const backToCloud = () => {
    localStorage.removeItem(MODE_KEY);
    setHidden('');
    if (token) setPhase('starting');
    else setPhase('signin');
  };

  /** Sign in with a personal access token (no server, no secret). */
  const signInWithToken = async () => {
    const clean = pat.trim();
    if (!clean) return;
    setError('');
    setStatus('Checking the token with GitHub…');
    try {
      const me = await api<{ login: string }>(clean, '/user');
      localStorage.setItem(TOKEN_KEY, clean);
      setToken(clean);
      setUser(me.login);
      setStatus('');
      setPhase('starting');
    } catch (e) {
      setStatus('');
      setError(explain(e));
    }
  };

  /** Sign in with the GitHub device flow. Needs an OAuth app client id. */
  const startDevice = async () => {
    if (!clientId.trim()) {
      setError('The device flow needs a client ID from a GitHub OAuth app.');
      return;
    }
    localStorage.setItem(CLIENT_KEY, clientId.trim());
    setError('');
    try {
      const d = await deviceStart(clientId.trim());
      if (d.error) {
        setError(d.error);
        return;
      }
      setDevice({ code: d.device_code, url: d.verification_uri, userCode: d.user_code });
      setStatus('Waiting for you to approve the code on GitHub…');
      const every = Math.max(5, d.interval) * 1000;
      const until = Date.now() + d.expires_in * 1000;
      const tick = async (): Promise<void> => {
        if (Date.now() > until) {
          setStatus('');
          setError('The code expired. Press the button again for a new code.');
          return;
        }
        const r = await devicePoll(clientId.trim(), d.device_code);
        if (r.access_token) {
          const me = await api<{ login: string }>(r.access_token, '/user');
          localStorage.setItem(TOKEN_KEY, r.access_token);
          setToken(r.access_token);
          setUser(me.login);
          setDevice(null);
          setStatus('');
          setPhase('starting');
          return;
        }
        if (r.error === 'authorization_pending' || r.error === 'slow_down') {
          window.setTimeout(tick, every);
          return;
        }
        setStatus('');
        setError(r.error === 'expired_token' ? 'The code expired. Press the button again.' : r.error || 'Sign-in failed.');
      };
      window.setTimeout(tick, every);
    } catch (e) {
      setError(String((e as Error).message || e));
    }
  };

  /** Find, create, start the Codespace and wait for port 4096. */
  const startCloud = useCallback(async () => {
    if (!token) return;
    setPhase('starting');
    setError('');
    setStatus('Looking for your Codespace…');
    try {
      const list = await api<{ codespaces: Codespace[] }>(token, '/user/codespaces?per_page=100');
      let cas = list.codespaces.find((c) => (c.repository?.full_name || '').toLowerCase() === `${REPO_OWNER}/${REPO_NAME}`);
      if (!cas) {
        setStatus('Making a Codespace for you. This happens once…');
        cas = await api<Codespace>(token, `/repos/${REPO_OWNER}/${REPO_NAME}/codespaces`, {
          method: 'POST',
          body: JSON.stringify({ ref: 'main' }),
        });
      }

      if (cas.state !== 'Available' && cas.state !== 'Running') {
        setStatus('Starting the cloud machine…');
        await api(token, `/user/codespaces/${cas.name}/start`, { method: 'POST' }).catch((e) => {
          const s = (e as { status?: number }).status;
          if (s !== 409) throw e;
        });
      }

      let state = cas.state;
      for (let i = 0; i < 60; i++) {
        if (state === 'Available' || state === 'Running') break;
        setStatus('Waiting for the cloud machine. This can take two minutes…');
        await new Promise((r) => setTimeout(r, 5000));
        const fresh = await api<Codespace>(token, `/user/codespaces/${cas.name}`);
        state = fresh.state;
        if (state === 'Failed' || state === 'Unavailable') throw new Error('The Codespace stopped with a problem. Try again, or delete it on GitHub.');
      }

      // Make port 4096 public, so the window can reach it without a GitHub login page.
      for (let i = 0; i < 12; i++) {
        try {
          await api(token, `/user/codespaces/${cas.name}/ports/${PORT}`, {
            method: 'PATCH',
            body: JSON.stringify({ visibility: 'public' }),
          });
          break;
        } catch {
          await new Promise((r) => setTimeout(r, 5000));
        }
      }

      const target = codespaceUrl(cas.name);
      setStatus('Waiting for OpenCode to start inside the Codespace…');
      let up = false;
      for (let i = 0; i < 40; i++) {
        if (await reachable(target)) {
          up = true;
          break;
        }
        await new Promise((r) => setTimeout(r, 5000));
      }
      if (!up) throw new Error('The Codespace is on, but port 4096 did not answer yet. Press Retry in a minute.');

      localStorage.setItem(TARGET_KEY, target);
      setUrl(target);
      setStatus('');
      setPhase('ready');
    } catch (e) {
      setStatus('');
      setError(explain(e));
      setPhase('failed');
    }
  }, [token]);

  // On load: if a token is saved, check it and go straight in.
  useEffect(() => {
    if (!token) return;
    let alive = true;
    (async () => {
      try {
        const me = await api<{ login: string }>(token, '/user');
        if (!alive) return;
        setUser(me.login);
        const saved = localStorage.getItem(TARGET_KEY) || '';
        if (saved && (await reachable(saved))) {
          setUrl(saved);
          setPhase('ready');
          return;
        }
        void startCloud();
      } catch (e) {
        if (!alive) return;
        setError(explain(e));
        setPhase('signin');
        localStorage.removeItem(TOKEN_KEY);
        setToken('');
      }
    })();
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Device mode: the app shell is visible, this gate shows only a small bar.
  if (hidden === 'device') {
    return (
      <div className="gate-bar">
        <span className="dot" />
        <span>Device mode: the Linux and the video tool run in your browser.</span>
        <button onClick={backToCloud}>Retry the cloud</button>
      </div>
    );
  }

  if (phase === 'ready' && url) {
    return (
      <div className="gate-full">
        <div className="remote-window">
          <div className="remote-title">
            <span className="dots" aria-hidden>
              <i /> <i /> <i />
            </span>
            <span className="remote-addr mono">{url.replace(/^https?:\/\//, '').slice(0, 44)}</span>
            <div className="spacer" />
            <span className="hint" style={{ fontSize: 11, opacity: 0.8 }}>
              {user || 'signed in'}
            </span>
            <button className="ghost" title="Reload" onClick={() => setUrl(url + '?r=' + Date.now())}>
              ⟳
            </button>
            <button className="ghost" title="Use the device instead" onClick={useDeviceMode}>
              ⇄
            </button>
            <button className="ghost" title="Sign out" onClick={signOut}>
              ⏻
            </button>
          </div>
          <div className="remote-screen" ref={wrapRef}>
            <iframe
              title="OpenCode Web UI"
              src={url}
              style={{
                width: 1440,
                height: Math.max(900, Math.round((wrapRef.current?.clientHeight || 800) / Math.max(scale, 0.1))),
                transform: `scale(${scale})`,
                transformOrigin: 'top left',
                border: 0,
                background: '#0b0f14',
              }}
            />
          </div>
        </div>
        <div className="gate-bar">
          <span className="dot ok" />
          <span>OpenCode 2.6.7 runs on the 64-bit Codespace. This screen only shows it.</span>
        </div>
      </div>
    );
  }

  return (
    <div className="gate-full">
      <div className="gate-box">
        <h1>
          Z<span>Linux</span>
        </h1>
        <p className="gate-lead">Sign in with GitHub to start OpenCode 2.6.7 on your own cloud machine.</p>

        {phase === 'starting' ? (
          <div className="gate-body">
            <div className="spinner" />
            <div className="hint mono">{status || 'Working…'}</div>
            <button onClick={useDeviceMode}>Use the device instead</button>
          </div>
        ) : phase === 'failed' ? (
          <div className="gate-body">
            <h2 style={{ fontSize: 16, margin: '0 0 6px' }}>The cloud machine is not available</h2>
            <p className="hint" style={{ marginTop: 0 }}>{error}</p>
            <div className="row" style={{ justifyContent: 'center' }}>
              <button className="primary" onClick={() => void startCloud()}>
                Retry the cloud
              </button>
              <button onClick={useDeviceMode}>Use the device</button>
            </div>
            <p className="hint">Device mode uses the Linux and the video tool inside this browser. Your files stay on this device.</p>
          </div>
        ) : (
          <div className="gate-body">
            <label>GitHub token (fine-grained or classic, with the codespace scope)</label>
            <input
              type="password"
              value={pat}
              onChange={(e) => setPat(e.target.value)}
              placeholder="ghp_… or github_pat_…"
              autoComplete="off"
              spellCheck={false}
            />
            <div className="row" style={{ marginTop: 10 }}>
              <button className="primary" onClick={() => void signInWithToken()} disabled={!pat.trim()}>
                Sign in
              </button>
              <button onClick={() => setShowDevice((v) => !v)}>Use a GitHub code</button>
            </div>
            {error && <div className="hint" style={{ color: '#ff6b6b', marginTop: 8 }}>{error}</div>}

            {showDevice && (
              <div className="gate-device">
                <label>OAuth app client ID</label>
                <input
                  value={clientId}
                  onChange={(e) => setClientId(e.target.value)}
                  placeholder="Iv1.…"
                  autoComplete="off"
                  spellCheck={false}
                />
                <button onClick={() => void startDevice()} style={{ marginTop: 8 }}>
                  Show a GitHub code
                </button>
                {device && (
                  <div style={{ marginTop: 12 }}>
                    <div className="hint">Put this code on github.com/login/device:</div>
                    <div className="gate-code mono">{device.userCode}</div>
                    <a href={device.url} target="_blank" rel="noreferrer">
                      Open github.com/login/device
                    </a>
                  </div>
                )}
              </div>
            )}

            <button className="gate-skip" onClick={useDeviceMode}>
              Skip the cloud and use this device
            </button>
            <p className="hint">
              The token stays in this browser. It goes only to GitHub, and it is used to start your Codespace.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
