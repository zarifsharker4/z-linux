import { useEffect, useRef, useState } from 'react';
import { deleteFile, download, formatSize, listFiles, renameFile, saveFile, type ZFile } from '../lib/store';

type Props = {
  onOpen: (f: ZFile) => void;
  onSendToLinux: (f: ZFile) => void;
  machineReady: boolean;
};

export function Files({ onOpen, onSendToLinux, machineReady }: Props) {
  const [files, setFiles] = useState<ZFile[]>([]);
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const refresh = async () => setFiles(await listFiles());

  useEffect(() => {
    refresh();
  }, []);

  const upload = async (list: FileList | null) => {
    if (!list?.length) return;
    setBusy(true);
    for (const f of Array.from(list)) await saveFile(f.name, f);
    await refresh();
    setBusy(false);
  };

  const newText = async () => {
    const name = prompt('New file name', 'file.txt');
    if (!name) return;
    await saveFile(name, new Blob([''], { type: 'text/plain' }));
    await refresh();
  };

  return (
    <div className="page">
      <h2>Files</h2>
      <p className="hint">
        These files are stored in your browser (IndexedDB), so they stay after a reload. Use “Send to Linux” to copy a
        file into the running Linux machine at <span className="mono">/root/</span>.
      </p>

      <div className="row" style={{ margin: '12px 0' }}>
        <button className="primary" onClick={() => inputRef.current?.click()} disabled={busy}>
          Upload file
        </button>
        <button onClick={newText}>New text file</button>
        <button onClick={refresh}>Refresh</button>
        <input
          ref={inputRef}
          type="file"
          multiple
          hidden
          onChange={(e) => upload(e.target.files)}
          aria-label="Upload files"
        />
      </div>

      <div className="card" style={{ padding: 0 }}>
        {files.length === 0 && <div className="hint" style={{ padding: 14 }}>No files yet. Upload one.</div>}
        {files.map((f) => (
          <div className="file-row" key={f.id}>
            <span aria-hidden>{f.type.startsWith('video') ? '▶' : f.type.startsWith('image') ? '▣' : '▤'}</span>
            <span className="name" title={f.name}>
              {f.name}
            </span>
            <span className="size">{formatSize(f.size)}</span>
            <button className="ghost" onClick={() => onOpen(f)}>
              Edit
            </button>
            <button className="ghost" onClick={() => download(f.blob, f.name)}>
              Get
            </button>
            <button
              className="ghost"
              disabled={!machineReady}
              title={machineReady ? 'Copy into /root in Linux' : 'Linux is still starting'}
              onClick={() => onSendToLinux(f)}
            >
              → Linux
            </button>
            <button
              className="ghost danger"
              onClick={async () => {
                if (!confirm('Delete ' + f.name + '?')) return;
                await deleteFile(f.id);
                refresh();
              }}
            >
              ✕
            </button>
          </div>
        ))}
      </div>

      <div className="row">
        <button
          onClick={async () => {
            if (!files.length) return;
            const f = files[0];
            const name = prompt('Rename file', f.name);
            if (!name) return;
            await renameFile(f.id, name);
            refresh();
          }}
        >
          Rename first file
        </button>
      </div>
    </div>
  );
}
