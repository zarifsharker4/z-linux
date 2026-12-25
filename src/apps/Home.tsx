import type { View } from '../App';
import type { Machine, VmStatus } from '../vm/machine';
import type { DeviceInfo, ModelChoice } from '../lib/device';

type Props = {
  status: VmStatus;
  device: DeviceInfo | null;
  recommended: ModelChoice | null;
  onOpen: (v: View) => void;
  onNewFile: (name: string, text: string) => void;
  machine: Machine | null;
};

export function Home({ status, device, recommended, onOpen, onNewFile, machine }: Props) {
  return (
    <div className="page">
      <h2>Z Linux</h2>
      <p className="hint">
        A real Linux machine in your browser. It runs an x86 Linux kernel and a shell. Every command you type runs in
        that machine, not in a demo.
      </p>

      <div className="tiles" style={{ marginTop: 14 }}>
        <button className="tile" onClick={() => onOpen('term')}>
          <span className="ico">▸_</span>
          <b>Terminal</b>
          <small>Real shell: ls, cd, cat, ps, vi, top.</small>
        </button>
        <button className="tile" onClick={() => onOpen('screen')}>
          <span className="ico">▭</span>
          <b>Screen</b>
          <small>The guest display (VGA).</small>
        </button>
        <button className="tile" onClick={() => onOpen('files')}>
          <span className="ico">▤</span>
          <b>Files</b>
          <small>Upload, download, delete. Send files into Linux.</small>
        </button>
        <button className="tile" onClick={() => onNewFile('notes.txt', '')}>
          <span className="ico">✎</span>
          <b>Editor</b>
          <small>Write text files and keep them in browser storage.</small>
        </button>
        <button className="tile" onClick={() => onOpen('video')}>
          <span className="ico">▶</span>
          <b>Video</b>
          <small>Real ffmpeg (WASM). Render video from your files.</small>
        </button>
        <button className="tile" onClick={() => onOpen('model')}>
          <span className="ico">◈</span>
          <b>Model</b>
          <small>{recommended ? 'Best model for this device: ' + recommended.name : 'Open-source local model'}</small>
        </button>
      </div>

      <h3>This device</h3>
      <div className="card">
        <div className="kv">
          <span>Linux</span>
          <span className={status === 'ready' ? 'badge ok' : 'badge'}>{status === 'ready' ? 'running' : status}</span>
        </div>
        <div className="kv">
          <span>CPU cores</span>
          <span>{device?.cores ?? '…'}</span>
        </div>
        <div className="kv">
          <span>RAM (browser hint)</span>
          <span>{device?.memoryGb ? device.memoryGb + ' GB' : 'not reported'}</span>
        </div>
        <div className="kv">
          <span>WebGPU</span>
          <span className={device?.webgpu ? 'badge ok' : 'badge no'}>{device ? (device.webgpu ? 'yes' : 'no') : '…'}</span>
        </div>
        <div className="kv">
          <span>Local model fits</span>
          <span>{recommended ? recommended.name : 'none (WebGPU missing)'}</span>
        </div>
      </div>

      <h3>Try this</h3>
      <div className="card">
        <div className="hint mono" style={{ lineHeight: 1.7 }}>
          uname -a
          <br />
          cat /proc/cpuinfo | head
          <br />
          df -h
          <br />
          free -m
          <br />
          vi /root/test.txt
        </div>
        <div className="row" style={{ marginTop: 10 }}>
          <button
            className="primary"
            disabled={!machine || status !== 'ready'}
            onClick={() => {
              machine?.run('uname -a; free -m; df -h');
              onOpen('term');
            }}
          >
            Run a real command
          </button>
          <button onClick={() => onOpen('term')}>Open terminal</button>
        </div>
      </div>
    </div>
  );
}
