import { useEffect, useState } from 'react';
import { LOCAL_MODELS, type DeviceInfo, type Settings } from '../lib/device';
import { formatSize, storageInfo } from '../lib/store';
import type { Machine } from '../vm/machine';

type Props = {
  settings: Settings;
  onSettings: (s: Settings) => void;
  device: DeviceInfo | null;
  machine: Machine | null;
  onSaveState: () => Promise<{ size: number; ok: boolean } | null>;
  onResetLinux: () => Promise<void>;
};

export function SettingsApp({ settings, onSettings, device, machine, onSaveState, onResetLinux }: Props) {
  const [quota, setQuota] = useState<{ usage: number; quota: number } | null>(null);
  const [note, setNote] = useState('');
  const [awake, setAwake] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    storageInfo().then(setQuota);
  }, []);

  const setRemote = (patch: Partial<Settings['remote']>) =>
    onSettings({ ...settings, remote: { ...settings.remote, ...patch } });

  const wake = async () => {
    try {
      const nav = navigator as unknown as {
        wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> };
      };
      const lock = await nav.wakeLock?.request('screen');
      if (!lock) {
        setNote('This browser has no Wake Lock API. Keep the app in the foreground for long jobs.');
        return;
      }
      setAwake(true);
      setNote('The screen will stay on while Z Linux is open.');
    } catch (e) {
      setNote('Wake Lock failed: ' + (e as Error).message);
    }
  };

  const saveState = async () => {
    setNote('Saving the Linux machine state…');
    const res = await onSaveState();
    if (!res) {
      setNote('Could not save a snapshot in this browser.');
      return;
    }
    setNote(res.ok ? 'Saved ' + formatSize(res.size) + ' to this browser.' : 'Snapshot is ' + formatSize(res.size) + ', but storage refused it.');
  };

  return (
    <div className="page">
      <h2>Settings</h2>

      <h3>Linux machine</h3>
      <div className="card">
        <label>Machine memory (apply after reload)</label>
        <select value={settings.memoryMb} onChange={(e) => onSettings({ ...settings, memoryMb: Number(e.target.value) })}>
          <option value={32}>32 MB (fast, small)</option>
          <option value={64}>64 MB (default)</option>
          <option value={128}>128 MB (desktop only)</option>
        </select>
        <div className="row" style={{ marginTop: 10 }}>
          <button onClick={wake} disabled={awake}>
            {awake ? 'Screen stays awake' : 'Keep screen awake'}
          </button>
          <button onClick={saveState} disabled={machine?.status !== 'ready'}>
            Save Linux state now
          </button>
          <button className="danger" onClick={() => onResetLinux()}>
            Reset Linux
          </button>
        </div>
        {note && <div className="hint mono" style={{ marginTop: 8 }}>{note}</div>}
        <p className="hint">
          The machine is saved automatically every 90 seconds and when the app goes to the background. Files you make in
          <span className="mono"> /root</span> come back after a reload. Reset Linux starts a clean machine.
        </p>
        <p className="hint">
          Background: while the tab is hidden, browsers slow timers down and Android can freeze the page. The machine keeps
          its state, but a long command can pause. Keep the screen on for long jobs.
        </p>
      </div>

      <h3>Local model</h3>
      <div className="card">
        <label>Model for this device</label>
        <select value={settings.localModel} onChange={(e) => onSettings({ ...settings, localModel: e.target.value })}>
          {LOCAL_MODELS.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name} — {m.size}
            </option>
          ))}
        </select>
        <label>
          <span style={{ display: 'inline-flex', gap: 8, alignItems: 'center' }}>
            <input
              type="checkbox"
              checked={settings.autoModel}
              onChange={(e) => onSettings({ ...settings, autoModel: e.target.checked })}
              style={{ width: 18, height: 18 }}
            />
            Pick and install the best model for this device on first open
          </span>
        </label>
        <p className="hint">
          Detected: {device?.cores ?? '?'} cores,{' '}
          {device?.memoryGb ? device.memoryGb + ' GB RAM' : 'RAM not reported'}, {device?.webgpu ? 'WebGPU on' : 'no WebGPU'}.
        </p>
      </div>

      <h3>API key (for larger models)</h3>
      <div className="card">
        <label>Base URL (OpenAI compatible)</label>
        <input value={settings.remote.baseUrl} onChange={(e) => setRemote({ baseUrl: e.target.value })} placeholder="https://api.openai.com/v1" />
        <label>Model name</label>
        <input value={settings.remote.model} onChange={(e) => setRemote({ model: e.target.value })} placeholder="gpt-4o-mini" />
        <label>API key</label>
        <input
          type="password"
          value={settings.remote.apiKey}
          onChange={(e) => setRemote({ apiKey: e.target.value })}
          placeholder="sk-..."
          autoComplete="off"
        />
        <p className="hint">
          The key stays in this browser (localStorage) and goes straight from your browser to the API provider. It is
          never sent to our server. You can remove it at any time.
        </p>
        <div className="row">
          <button
            onClick={() => {
              navigator.clipboard?.writeText(JSON.stringify({ baseUrl: settings.remote.baseUrl, model: settings.remote.model }));
              setCopied(true);
              setTimeout(() => setCopied(false), 1500);
            }}
          >
            {copied ? 'Copied' : 'Copy endpoint + model'}
          </button>
          <button className="danger" onClick={() => setRemote({ apiKey: '' })}>
            Remove key
          </button>
        </div>
      </div>

      <h3>Storage</h3>
      <div className="card">
        <div className="kv">
          <span>Used by Z Linux</span>
          <span>{quota?.usage ? formatSize(quota.usage) : '…'}</span>
        </div>
        <div className="kv">
          <span>Quota</span>
          <span>{quota?.quota ? formatSize(quota.quota) : 'not reported'}</span>
        </div>
        <div className="row" style={{ marginTop: 10 }}>
          <button
            className="danger"
            onClick={async () => {
              if (!confirm('Delete all Z Linux files, the saved machine and settings?')) return;
              localStorage.clear();
              indexedDB.deleteDatabase('zlinux');
              indexedDB.deleteDatabase('zlinux-state');
              location.reload();
            }}
          >
            Clear all app data
          </button>
        </div>
      </div>

      <h3>About</h3>
      <div className="card hint">
        Z Linux v1. Linux: Buildroot Linux 2.6.34 (i686) booting from a real disk image under v86, an x86 emulator in
        WebAssembly. Video: FFmpeg compiled to WebAssembly. Local models: MLC WebLLM with WebGPU.
      </div>
    </div>
  );
}
