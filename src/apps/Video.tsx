import { useEffect, useRef, useState } from 'react';
import { download, formatSize, listFiles, saveFile, type ZFile } from '../lib/store';

const CORE = 'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/esm';

// FFmpeg (real, compiled to WebAssembly) runs in a worker, so the UI stays alive.
const WORKER_SRC = `
self.onmessage = async (ev) => {
  const { coreURL, wasmURL, wasmBinary, args, files, out } = ev.data;
  const log = (m) => self.postMessage({ type: 'log', message: String(m) });
  try {
    log('loading ffmpeg core');
    const mod = await import(coreURL);
    const factory = mod.default;
    const Module = await factory({
      wasmBinary: new Uint8Array(wasmBinary),
      locateFile: (p) => (p.endsWith('.wasm') ? wasmURL : coreURL),
      print: log,
      printErr: log,
      stdin: () => null,
    });
    log('ffmpeg core is ready');
    for (const f of files) Module.FS.writeFile(f.name, new Uint8Array(f.data));
    log('$ ffmpeg ' + args.join(' '));
    const code = await Module.exec(...args);
    log('ffmpeg exit code ' + code);
    const data = Module.FS.readFile(out);
    self.postMessage({ type: 'done', data: data.buffer }, [data.buffer]);
  } catch (err) {
    self.postMessage({ type: 'error', message: String((err && err.message) || err) });
  }
};
`;

type Props = { onSendToLinux: (f: ZFile) => void };

export function Video({ onSendToLinux }: Props) {
  const workerRef = useRef<Worker | null>(null);
  const wasmRef = useRef<ArrayBuffer | null>(null);
  const [ready, setReady] = useState(false);
  const [log, setLog] = useState('');
  const [busy, setBusy] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [files, setFiles] = useState<ZFile[]>([]);
  const [selected, setSelected] = useState('');
  const [op, setOp] = useState('mp4');
  const [from, setFrom] = useState('00:00:00');
  const [to, setTo] = useState('00:00:05');
  const [width, setWidth] = useState('480');
  const [out, setOut] = useState<ZFile | null>(null);
  const [outUrl, setOutUrl] = useState('');

  useEffect(() => {
    listFiles().then((f) => {
      setFiles(f);
      const v = f.find((x) => x.type.startsWith('video'));
      if (v) setSelected(v.id);
    });
  }, []);

  const prepare = async (): Promise<Worker> => {
    if (workerRef.current) return workerRef.current;
    setLog((l) => l + '\nDownloading ffmpeg core (about 31 MB, saved by the browser cache)…');
    const wasmRes = await fetch(`${CORE}/ffmpeg-core.wasm`);
    if (!wasmRes.ok) throw new Error('cannot download ffmpeg core: ' + wasmRes.status);
    wasmRef.current = await wasmRes.arrayBuffer();
    const worker = new Worker(URL.createObjectURL(new Blob([WORKER_SRC], { type: 'text/javascript' })), { type: 'module' });
    worker.addEventListener('message', (ev: MessageEvent) => {
      const d = ev.data as { type: string; message?: string; data?: ArrayBuffer };
      if (d.type === 'log') setLog((l) => (l + '\n' + (d.message ?? '')).slice(-6000));
      if (d.type === 'error') setLog((l) => l + '\nERROR: ' + d.message);
    });
    workerRef.current = worker;
    setReady(true);
    return worker;
  };

  const render = async (args: string[], outName: string, mime: string, input?: { name: string; bytes: Uint8Array }) => {
    setBusy(true);
    setElapsed(0);
    const timer = setInterval(() => setElapsed((s) => s + 1), 1000);
    try {
      const worker = await prepare();
      const result = new Promise<ArrayBuffer>((resolve, reject) => {
        const onMsg = (ev: MessageEvent) => {
          const d = ev.data as { type: string; data?: ArrayBuffer; message?: string };
          if (d.type === 'done' && d.data) {
            worker.removeEventListener('message', onMsg);
            resolve(d.data);
          } else if (d.type === 'error') {
            worker.removeEventListener('message', onMsg);
            reject(new Error(d.message));
          }
        };
        worker.addEventListener('message', onMsg);
      });
      worker.postMessage({
        coreURL: `${CORE}/ffmpeg-core.js`,
        wasmURL: `${CORE}/ffmpeg-core.wasm`,
        wasmBinary: wasmRef.current,
        args,
        out: outName,
        files: input ? [{ name: input.name, data: input.bytes.buffer }] : [],
      });
      const data = await result;
      const blob = new Blob([data], { type: mime });
      const saved = await saveFile(outName, blob);
      setOut(saved);
      setOutUrl(URL.createObjectURL(blob));
      setFiles(await listFiles());
      setLog((l) => l + `\nDone: ${outName} (${formatSize(blob.size)})`);
    } catch (err) {
      setLog((l) => l + '\nERROR: ' + (err as Error).message);
    } finally {
      clearInterval(timer);
      setBusy(false);
    }
  };

  const startConvert = async () => {
    const file = files.find((f) => f.id === selected);
    if (!file) {
      setLog((l) => l + '\nPick a video file first. Upload one in Files.');
      return;
    }
    const bytes = new Uint8Array(await file.blob.arrayBuffer());
    const ext = file.name.split('.').pop() || 'bin';
    const input = { name: 'input.' + ext, bytes };
    if (op === 'mp4') {
      await render(['-i', 'input.' + ext, '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '30', '-c:a', 'aac', 'out.mp4'], 'out.mp4', 'video/mp4', input);
    } else if (op === 'gif') {
      await render(['-i', 'input.' + ext, '-vf', `fps=10,scale=${width}:-1:flags=lanczos`, '-loop', '0', 'out.gif'], 'out.gif', 'image/gif', input);
    } else if (op === 'clip') {
      await render(['-ss', from, '-to', to, '-i', 'input.' + ext, '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '28', '-c:a', 'aac', 'clip.mp4'], 'clip.mp4', 'video/mp4', input);
    } else if (op === 'resize') {
      await render(['-i', 'input.' + ext, '-vf', `scale=${width}:-2`, '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '28', '-c:a', 'copy', 'small.mp4'], 'small.mp4', 'video/mp4', input);
    } else if (op === 'audio') {
      await render(['-i', 'input.' + ext, '-vn', '-c:a', 'libmp3lame', 'out.mp3'], 'out.mp3', 'audio/mpeg', input);
    } else if (op === 'thumb') {
      await render(['-ss', from, '-i', 'input.' + ext, '-frames:v', '1', 'thumb.png'], 'thumb.png', 'image/png', input);
    }
  };

  const renderSample = () =>
    render(
      ['-f', 'lavfi', '-i', 'testsrc=duration=4:size=480x270:rate=24', '-pix_fmt', 'yuv420p', '-c:v', 'libx264', '-preset', 'ultrafast', 'z-linux-sample.mp4'],
      'z-linux-sample.mp4',
      'video/mp4',
    );

  return (
    <div className="page">
      <h2>Video</h2>
      <p className="hint">
        Real FFmpeg 6, compiled to WebAssembly, runs in a worker on this device. It converts and cuts video locally. No
        file goes to a server.
      </p>

      <div className="card">
        <label>Input file (from Files)</label>
        <select value={selected} onChange={(e) => setSelected(e.target.value)} aria-label="Input video">
          <option value="">— pick a video —</option>
          {files.map((f) => (
            <option key={f.id} value={f.id}>
              {f.name} ({formatSize(f.size)})
            </option>
          ))}
        </select>

        <label>Task</label>
        <select value={op} onChange={(e) => setOp(e.target.value)} aria-label="Task">
          <option value="mp4">Convert to MP4 (H.264)</option>
          <option value="clip">Cut a clip</option>
          <option value="resize">Resize</option>
          <option value="gif">Make a GIF</option>
          <option value="audio">Extract audio (MP3)</option>
          <option value="thumb">Take a picture</option>
        </select>

        {(op === 'clip' || op === 'thumb') && (
          <div className="row">
            <div style={{ flex: 1 }}>
              <label>From (hh:mm:ss)</label>
              <input value={from} onChange={(e) => setFrom(e.target.value)} />
            </div>
            {op === 'clip' && (
              <div style={{ flex: 1 }}>
                <label>To (hh:mm:ss)</label>
                <input value={to} onChange={(e) => setTo(e.target.value)} />
              </div>
            )}
          </div>
        )}
        {(op === 'gif' || op === 'resize') && (
          <>
            <label>Width in pixels</label>
            <input value={width} onChange={(e) => setWidth(e.target.value)} inputMode="numeric" />
          </>
        )}

        <div className="row" style={{ marginTop: 12 }}>
          <button className="primary" onClick={startConvert} disabled={busy}>
            Render
          </button>
          <button onClick={renderSample} disabled={busy}>
            Render test clip
          </button>
          {busy && <span className="badge">{elapsed}s</span>}
          {ready && !busy && <span className="badge ok">ffmpeg ready</span>}
        </div>
      </div>

      {out && (
        <div className="card">
          <div className="kv">
            <span>Output</span>
            <span className="mono">{out.name}</span>
          </div>
          <div className="kv">
            <span>Size</span>
            <span>{formatSize(out.size)}</span>
          </div>
          {out.type.startsWith('video') && <video src={outUrl} controls playsInline style={{ width: '100%', marginTop: 10, borderRadius: 10 }} />}
          {out.type.startsWith('image') && <img src={outUrl} alt="output" style={{ width: '100%', marginTop: 10, borderRadius: 10 }} />}
          <div className="row" style={{ marginTop: 10 }}>
            <button onClick={() => download(out.blob, out.name)}>Download</button>
            <button onClick={() => onSendToLinux(out)}>Send to Linux (/root)</button>
          </div>
        </div>
      )}

      <h3>FFmpeg log</h3>
      <div className="log">{log || 'Not started.'}</div>
      <p className="hint" style={{ marginTop: 10 }}>
        Rendering uses your CPU. A 1-minute phone video can take a few minutes. Keep the app open while it runs.
      </p>
    </div>
  );
}
