import { useEffect, useRef, useState } from 'react';
import { Terminal } from '@xterm/xterm';
import { FitAddon } from '@xterm/addon-fit';
import type { Machine } from '../vm/machine';
import { termBus } from '../vm/bus';
import { KeyBar } from './KeyBar';

type Props = { machine: Machine };

export function TerminalView({ machine }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const termRef = useRef<Terminal | null>(null);
  const ctrlRef = useRef(false);
  const [ctrl, setCtrl] = useState(false);
  ctrlRef.current = ctrl;

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const term = new Terminal({
      cursorBlink: true,
      fontSize: 13,
      fontFamily: "'JetBrains Mono', ui-monospace, Menlo, Consolas, monospace",
      scrollback: 3000,
      theme: {
        background: '#05080b',
        foreground: '#d8e2ee',
        cursor: '#35d38a',
        selectionBackground: 'rgba(72,169,255,0.35)',
      },
    });
    const fit = new FitAddon();
    term.loadAddon(fit);
    term.open(host);
    termRef.current = term;
    const doFit = () => {
      try {
        fit.fit();
      } catch {
        /* ignore */
      }
    };
    doFit();
    const ro = new ResizeObserver(doFit);
    ro.observe(host);
    window.addEventListener('resize', doFit);
    window.addEventListener('orientationchange', doFit);

    // Guest -> terminal (batched per frame).
    const decoder = new TextDecoder();
    let pending = '';
    let raf = 0;
    const flush = () => {
      raf = 0;
      if (pending) term.write(pending);
      pending = '';
    };
    const onOutput = (bytes: Uint8Array) => {
      pending += decoder.decode(bytes, { stream: true });
      if (pending.length > 65536) {
        term.write(pending);
        pending = '';
        return;
      }
      if (!raf) raf = requestAnimationFrame(flush);
    };
    termBus.add(onOutput);

    // Terminal -> guest.
    term.onData((data) => {
      if (ctrlRef.current && data.length === 1) {
        machine.send(String.fromCharCode(data.toUpperCase().charCodeAt(0) & 0x1f));
        setCtrl(false);
        return;
      }
      machine.send(data);
    });

    host.addEventListener('click', () => term.focus());

    return () => {
      termBus.remove(onOutput);
      window.removeEventListener('resize', doFit);
      window.removeEventListener('orientationchange', doFit);
      ro.disconnect();
      term.dispose();
      termRef.current = null;
    };
  }, [machine]);

  const send = (s: string) => {
    machine.send(s);
    termRef.current?.focus();
  };

  const paste = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (text) machine.send(text);
    } catch {
      window.alert('The browser blocked clipboard read. Long-press the terminal and use Paste.');
    }
  };

  return (
    <div className="term-wrap">
      <div className="term-host" ref={hostRef} />
      <KeyBar ctrl={ctrl} onCtrl={() => setCtrl((v) => !v)} onSend={send} onPaste={paste} />
    </div>
  );
}
