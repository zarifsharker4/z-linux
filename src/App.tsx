import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Machine, type VmStatus } from './vm/machine';
import { termBus } from './vm/bus';
import { TerminalView } from './components/TerminalView';
import { Home } from './apps/Home';
import { Files } from './apps/Files';
import { Editor } from './apps/Editor';
import { Video } from './apps/Video';
import { ModelApp } from './apps/Model';
import { SettingsApp } from './apps/Settings';
import { CloudGate } from './apps/Cloud';
import type { Settings } from './lib/device';
import { loadSettings, saveSettings, detectDevice, pickModel, type DeviceInfo } from './lib/device';
import { saveFile, type ZFile } from './lib/store';
import { readState, writeState, clearState } from './lib/state';

export type View = 'home' | 'term' | 'screen' | 'files' | 'editor' | 'video' | 'model' | 'settings';

const TABS: { id: View; label: string; icon: string }[] = [
  { id: 'home', label: 'Home', icon: '▦' },
  { id: 'term', label: 'Terminal', icon: '>_' },
  { id: 'screen', label: 'Screen', icon: '▭' },
  { id: 'files', label: 'Files', icon: '▤' },
  { id: 'video', label: 'Video', icon: '▶' },
  { id: 'model', label: 'Model', icon: '◈' },
];

export default function App() {
  const [view, setView] = useState<View>('home');
  const [status, setStatus] = useState<VmStatus>('idle');
  const [detail, setDetail] = useState('');
  const [settings, setSettings] = useState<Settings>(() => loadSettings());
  const [device, setDevice] = useState<DeviceInfo | null>(null);
  const [editing, setEditing] = useState<ZFile | null>(null);
  const screenRef = useRef<HTMLDivElement>(null);
  const machineRef = useRef<Machine | null>(null);
  const [, force] = useState(0);

  const update = useCallback((s: VmStatus, d?: string) => {
    setStatus(s);
    if (d) setDetail(d);
  }, []);

  // The Linux image is big (49 MB). Start the machine only when a tab needs it.
  const [wantMachine, setWantMachine] = useState(false);
  useEffect(() => {
    if (view === 'term' || view === 'screen') setWantMachine(true);
  }, [view]);

  useEffect(() => {
    if (!wantMachine) return;
    if (machineRef.current) return;
    const machine = new Machine({
      status: (s, d) => {
        setStatus(s);
        if (d) setDetail(d);
      },
      output: (b) => termBus.emit(b),
    });
    machineRef.current = machine;
    const mem = settings.memoryMb;
    const image = settings.image;
    readState().then((state) => {
      if (state) {
        update('booting', 'restoring saved Linux state');
        machine.boot(mem, screenRef.current, state, image);
      } else {
        machine.boot(mem, screenRef.current, undefined, image);
      }
    });
    return () => {
      machine.destroy();
      machineRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wantMachine]);

  // Device probe for the model picker.
  useEffect(() => {
    detectDevice().then(setDevice);
  }, []);

  useEffect(() => saveSettings(settings), [settings]);

  // Persist the running Linux machine: files in /root survive a reload through a snapshot.
  useEffect(() => {
    const save = async () => {
      const m = machineRef.current;
      if (!m || m.status !== 'ready') return;
      const buf = await m.saveSnapshot();
      if (buf && buf.byteLength < 64 * 1024 * 1024) await writeState(buf);
    };
    const timer = window.setInterval(save, 90_000);
    const onHide = () => {
      if (document.hidden) void save();
    };
    document.addEventListener('visibilitychange', onHide);
    window.addEventListener('pagehide', onHide);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onHide);
      window.removeEventListener('pagehide', onHide);
    };
  }, []);

  // Keep the screen size sane when the tab becomes visible again.
  useEffect(() => {
    const onVis = () => {
      if (!document.hidden) force((n) => n + 1);
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);

  const machine = machineRef.current;

  const saveNow = async () => {
    const m = machineRef.current;
    if (!m) return null;
    const buf = await m.saveSnapshot();
    if (!buf) return null;
    const ok = await writeState(buf);
    return { size: buf.byteLength, ok };
  };

  const resetLinux = async () => {
    await clearState();
    location.reload();
  };
  const recommended = useMemo(() => (device ? pickModel(device) : null), [device]);

  const openFile = async (f: ZFile) => {
    setEditing(f);
    setView('editor');
  };

  const onCreate = async (name: string, text: string) => {
    const f = await saveFile(name, new Blob([text], { type: 'text/plain' }));
    setEditing(f);
    setView('editor');
  };

  const sendToLinux = async (file: ZFile) => {
    if (!machine) return;
    const buf = new Uint8Array(await file.blob.arrayBuffer());
    await machine.writeFile('/root/' + file.name, buf);
    setView('term');
  };

  const booting = status === 'idle' || status === 'booting' || status === 'downloading';

  return (
    <>
      <CloudGate onDevice={() => setView('term')} />
      <div className="app">
        <header className="topbar">
          <div className="logo">
            Z<span>Linux</span>
          </div>
          <span className={`status-dot ${status === 'ready' ? 'ready' : status === 'error' ? 'error' : ''}`} />
          <div className="status-text">
            {status === 'ready' ? 'Linux is running' : status === 'error' ? 'Start failed: ' + detail : 'Starting Linux… ' + detail}
          </div>
          <div className="spacer" />
          <button className="ghost" onClick={() => setView('settings')} aria-label="Settings">
            ⚙
          </button>
          <button
            className="ghost"
            aria-label="Full screen"
            onClick={() => {
              if (document.fullscreenElement) document.exitFullscreen();
              else document.documentElement.requestFullscreen?.().catch(() => {});
            }}
          >
            ⛶
          </button>
        </header>

        <main className="main">
          <div style={{ display: view === 'term' ? 'flex' : 'none', flex: 1, minHeight: 0 }}>
            {machine && <TerminalView machine={machine} />}
          </div>

          <div className="screen-host" ref={screenRef} style={{ display: view === 'screen' ? 'flex' : 'none' }} />

          {view === 'home' && (
            <Home
              status={status}
              device={device}
              recommended={recommended}
              onOpen={setView}
              onNewFile={onCreate}
              machine={machine}
            />
          )}
          {view === 'files' && (
            <Files onOpen={openFile} onSendToLinux={sendToLinux} machineReady={status === 'ready'} />
          )}
          {view === 'editor' && <Editor file={editing} onSaved={(f) => setEditing(f)} />}
          {view === 'video' && <Video onSendToLinux={sendToLinux} />}
          {view === 'model' && (
            <ModelApp device={device} recommended={recommended} settings={settings} onSettings={setSettings} />
          )}
          {view === 'settings' && (
            <SettingsApp
              settings={settings}
              onSettings={setSettings}
              device={device}
              machine={machine}
              onSaveState={saveNow}
              onResetLinux={resetLinux}
            />
          )}

          {booting && view === 'term' && (
            <div className="boot-cover">
              <div className="logo" style={{ fontSize: 28 }}>
                Z<span>Linux</span>
              </div>
              <div className="hint">
                Loading a real Linux machine (x86, emulated by v86 in WebAssembly).
                <br />
                Alpine Linux takes about 30 seconds on a phone. The first start is the slowest.
              </div>
              <div className="bar">
                <i />
              </div>
              <div className="hint mono">{detail || 'starting machine'}</div>
            </div>
          )}
        </main>

        <nav
          className="tabbar"
          aria-label="Apps"
          onKeyDown={(e) => {
            if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
            const i = TABS.findIndex((t) => t.id === view);
            const next = TABS[(i + (e.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length];
            e.preventDefault();
            setView(next.id);
          }}
        >
          {TABS.map((t) => (
            <button
              key={t.id}
              className={view === t.id || (t.id === 'files' && view === 'editor') ? 'active' : ''}
              onClick={() => setView(t.id)}
              aria-current={view === t.id}
            >
              <span className="ico" aria-hidden>
                {t.icon}
              </span>
              {t.label}
            </button>
          ))}
        </nav>
      </div>
    </>
  );
}
