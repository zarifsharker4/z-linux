import { useEffect, useRef, useState } from 'react';
import type { DeviceInfo, ModelChoice, Settings } from '../lib/device';
import { LOCAL_MODELS } from '../lib/device';

type Props = {
  device: DeviceInfo | null;
  recommended: ModelChoice | null;
  settings: Settings;
  onSettings: (s: Settings) => void;
};

type Msg = { role: 'user' | 'assistant'; content: string };
type Engine = {
  chat: { completions: { create: (o: unknown) => Promise<{ choices: { message: { content: string } }[] }> } };
  unload?: () => Promise<void>;
};
type Progress = { progress: number; text: string };

export function ModelApp({ device, recommended, settings, onSettings }: Props) {
  const engineRef = useRef<Engine | null>(null);
  const [loaded, setLoaded] = useState<string | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [status, setStatus] = useState('');
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [autoTried, setAutoTried] = useState(false);
  const chatEnd = useRef<HTMLDivElement>(null);

  const localModel = settings.localModel || LOCAL_MODELS[0].id;
  const cloud = !!settings.remote.apiKey;

  useEffect(() => {
    chatEnd.current?.scrollIntoView({ behavior: 'smooth' });
  }, [msgs, busy]);

  const loadLocal = async (modelId: string) => {
    if (!device?.webgpu) {
      setStatus(
        'This browser does not have WebGPU, so a local model cannot run. Use an API key in Settings, or open the app in Chrome on a device with WebGPU.',
      );
      return;
    }
    if (engineRef.current && loaded === modelId) return;
    setBusy(true);
    setStatus('Downloading and loading ' + modelId + ' from Hugging Face…');
    try {
      const webllm = await import('@mlc-ai/web-llm');
      await engineRef.current?.unload?.();
      engineRef.current = null;
      const engine = (await webllm.CreateMLCEngine(modelId, {
        initProgressCallback: (r: { progress: number; text: string }) => setProgress({ progress: r.progress, text: r.text }),
      })) as unknown as Engine;
      engineRef.current = engine;
      setLoaded(modelId);
      setStatus('Model is ready. It runs on this device with WebGPU.');
    } catch (err) {
      setStatus('Model load failed: ' + (err as Error).message);
    } finally {
      setBusy(false);
      setProgress(null);
    }
  };

  // Auto install a small model on first open.
  useEffect(() => {
    if (autoTried || !device || !settings.autoModel) return;
    setAutoTried(true);
    const pick = LOCAL_MODELS[0];
    if (!device.webgpu) {
      setStatus(
        'No WebGPU on this device. A local model cannot run here. Add an API key in Settings to use a larger hosted model.',
      );
      return;
    }
    loadLocal(pick.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [device, settings.autoModel]);

  const send = async () => {
    const text = input.trim();
    if (!text || busy) return;
    setInput('');
    const next: Msg[] = [...msgs, { role: 'user', content: text }];
    setMsgs(next);
    setBusy(true);
    try {
      if (cloud) {
        const r = await fetch(settings.remote.baseUrl.replace(/\/$/, '') + '/chat/completions', {
          method: 'POST',
          headers: { 'content-type': 'application/json', authorization: 'Bearer ' + settings.remote.apiKey },
          body: JSON.stringify({
            model: settings.remote.model,
            messages: next.map((m) => ({ role: m.role, content: m.content })),
          }),
        });
        if (!r.ok) throw new Error(`${r.status} ${await r.text().catch(() => '')}`.slice(0, 300));
        const data = await r.json();
        setMsgs([...next, { role: 'assistant', content: data.choices?.[0]?.message?.content ?? '(empty reply)' }]);
      } else {
        const engine = engineRef.current;
        if (!engine) throw new Error('No local model is loaded yet.');
        const res = await engine.chat.completions.create({
          messages: next.map((m) => ({ role: m.role, content: m.content })),
          temperature: 0.7,
          max_tokens: 512,
        });
        setMsgs([...next, { role: 'assistant', content: res.choices[0].message.content }]);
      }
    } catch (err) {
      setMsgs([...next, { role: 'assistant', content: 'Error: ' + (err as Error).message }]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page">
      <h2>Model</h2>
      <p className="hint">
        Open-source models run on your device with WebGPU. Bigger models need an API key. Nothing is faked: a model works
        only when it is loaded and replies.
      </p>

      <div className="card">
        <div className="kv">
          <span>WebGPU</span>
          <span className={device?.webgpu ? 'badge ok' : 'badge no'}>
            {device ? (device.webgpu ? 'available' : 'not available') : 'checking…'}
          </span>
        </div>
        <div className="kv">
          <span>Best model for this device</span>
          <span>{recommended ? recommended.name : 'API model only'}</span>
        </div>
        <div className="kv">
          <span>Loaded now</span>
          <span className={loaded ? 'badge ok' : 'badge'}>{loaded ?? 'none'}</span>
        </div>
        <div className="kv">
          <span>Cloud model</span>
          <span>{cloud ? settings.remote.model : 'no API key'}</span>
        </div>

        {progress && (
          <>
            <div className="bar" style={{ background: '#1f2b3a', height: 6, borderRadius: 99, overflow: 'hidden', marginTop: 12 }}>
              <i style={{ display: 'block', height: '100%', width: `${Math.round(progress.progress * 100)}%`, background: '#35d38a' }} />
            </div>
            <div className="hint mono" style={{ marginTop: 6 }}>
              {Math.round(progress.progress * 100)}% {progress.text}
            </div>
          </>
        )}

        <div className="row" style={{ marginTop: 12 }}>
          <select
            value={localModel}
            onChange={(e) => onSettings({ ...settings, localModel: e.target.value })}
            aria-label="Local model"
            style={{ flex: 1 }}
          >
            {LOCAL_MODELS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.name} — {m.size}
              </option>
            ))}
          </select>
          <button className="primary" onClick={() => loadLocal(localModel)} disabled={busy || !device?.webgpu}>
            Install model
          </button>
        </div>
        {status && <div className="hint" style={{ marginTop: 8 }}>{status}</div>}
      </div>

      <div className="chat">
        {msgs.length === 0 && <div className="hint">Messages appear here. Try “Explain what a Linux kernel does”.</div>}
        {msgs.map((m, i) => (
          <div key={i} className={'msg ' + m.role}>
            <b style={{ fontSize: 11, opacity: 0.6 }}>{m.role === 'user' ? 'you' : 'model'}</b>
            <div>{m.content}</div>
          </div>
        ))}
        {busy && <div className="hint">working…</div>}
        <div ref={chatEnd} />
      </div>

      <div className="row">
        <input
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && send()}
          placeholder={cloud ? 'Ask ' + settings.remote.model : 'Ask the local model'}
          aria-label="Message"
          style={{ flex: 1, minWidth: 160 }}
        />
        <button className="primary" onClick={send} disabled={busy}>
          Send
        </button>
      </div>

      <p className="hint" style={{ marginTop: 12 }}>
        Local models are limited by device memory. A 7B+ model on 4 GB of RAM will be very slow or fail. For big models,
        add an API key in Settings. Model downloads go through your browser cache, not our server.
      </p>
    </div>
  );
}
