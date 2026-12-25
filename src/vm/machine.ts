import { V86 } from 'v86';

export type VmStatus = 'idle' | 'downloading' | 'booting' | 'ready' | 'error';

export type MachineEvents = {
  status: (s: VmStatus, detail?: string) => void;
  output: (bytes: Uint8Array) => void;
};

const asset = (p: string) => new URL(p, document.baseURI).href;

/** A real x86 operating system image that v86 can boot from a CD-ROM. */
export type ImageId = 'alpine' | 'buildroot';

export type ImageInfo = {
  id: ImageId;
  name: string;
  iso: string;
  memoryMb: number;
  /** Give the guest a network card and a relay, so it can reach the internet. */
  network: boolean;
};

export const IMAGES: Record<ImageId, ImageInfo> = {
  alpine: {
    id: 'alpine',
    name: 'Alpine Linux 3.20 (x86, apk package manager)',
    iso: 'os/alpine-virt.iso',
    memoryMb: 128,
    network: true,
  },
  buildroot: {
    id: 'buildroot',
    name: 'Buildroot Linux 2.6.34 (x86, busybox only)',
    iso: 'os/linux.iso',
    memoryMb: 64,
    network: false,
  },
};

/**
 * v86 network relay. A wisp server carries the guest's TCP over one WebSocket.
 * The public wisp relay below is reachable, but DHCP from the guest did not complete in our
 * tests, so a working guest network needs a relay of your own. See README.
 */
export const NETWORK_RELAY = 'wisps://wisp.mercurywork.shop/';

/** Real x86 Linux emulated by v86 in WebAssembly. */
export class Machine {
  emulator: V86 | null = null;
  status: VmStatus = 'idle';
  private queue: Uint8Array[] = [];
  private pump: number | null = null;
  private decoder = new TextDecoder();
  private seen = '';
  private loggedIn = false;
  private screenEl: HTMLElement | null = null;
  private restored = false;
  private prompted = false;

  constructor(private events: MachineEvents) {}

  private setStatus(s: VmStatus, detail?: string) {
    this.status = s;
    this.events.status(s, detail);
  }

  private drain() {
    if (this.pump !== null) return;
    this.pump = window.setTimeout(() => {
      this.pump = null;
      const chunk = this.queue.shift();
      if (chunk && this.emulator) this.emulator.serial0_send(this.decoder.decode(chunk));
      if (this.queue.length) this.drain();
    }, 30);
  }

  boot(memoryMb: number, screenEl: HTMLElement | null, initialState?: ArrayBuffer, imageId: ImageId = 'alpine') {
    if (this.emulator) return this.emulator;
    this.screenEl = screenEl;
    const image = IMAGES[imageId] ?? IMAGES.alpine;
    this.setStatus('booting', 'loading ' + image.name);

    const config: Record<string, unknown> = {
      wasm_path: asset('v86/v86.wasm'),
      bios: { url: asset('v86/seabios.bin') },
      vga_bios: { url: asset('v86/vgabios.bin') },
      cdrom: { url: asset(image.iso) },
      memory_size: Math.max(memoryMb, image.memoryMb) * 1024 * 1024,
      vga_memory_size: 4 * 1024 * 1024,
      autostart: false,
      disable_speaker: true,
      boot_order: 0x123,
    };
    if (image.network) {
      // Alpine's virt kernel has virtio drivers, so v86's virtio-net gives the guest eth0.
      config.net_device = { type: 'virtio' };
      config.network_relay_url = NETWORK_RELAY;
    }
    if (screenEl) config.screen_container = screenEl;
    if (initialState) {
      config.initial_state = { buffer: initialState };
      this.restored = true;
      this.loggedIn = true;
    }

    const emulator = new V86(config as never);
    this.emulator = emulator;
    (window as unknown as { __vm?: unknown }).__vm = emulator;

    emulator.add_listener('emulator-ready', () => {
      this.setStatus('booting', 'kernel starting');
      try {
        emulator.run();
      } catch (err) {
        this.setStatus('error', (err as Error).message);
      }
      if (this.restored) {
        setTimeout(() => {
          this.events.output(new TextEncoder().encode('\r\n[Z Linux] restored saved Linux state\r\n'));
          this.queue.push(new TextEncoder().encode('\n'));
          this.drain();
          this.setStatus('ready');
        }, 1200);
      }
    });
    emulator.add_listener('emulator-stopped', () => {
      if (this.status !== 'ready') this.setStatus('error', 'machine stopped');
    });

    emulator.add_listener('serial0-output-byte', (byte: number) => {
      const buf = new Uint8Array([byte]);
      this.events.output(buf);
      this.seen += String.fromCharCode(byte);
      if (this.seen.length > 8000) this.seen = this.seen.slice(-8000);
      if (!this.loggedIn && /login:/.test(this.seen)) {
        this.loggedIn = true;
        this.setStatus('booting', 'logging in as root');
        this.queue.push(new TextEncoder().encode('root\n'));
        this.drain();
      }
      if (this.restored && !this.prompted && /(\/root%|~ #|:~#)\s*$/.test(this.seen.slice(-40))) {
        this.prompted = true;
        this.setStatus('ready');
      }
      if (this.loggedIn && !this.restored && /(\/root%|~ #|:~#)\s*$/.test(this.seen.slice(-40))) this.setStatus('ready');
    });

    return emulator;
  }

  /** Type text from the terminal. */
  send(data: string) {
    if (!this.emulator) return;
    this.queue.push(new TextEncoder().encode(data));
    this.drain();
  }

  /** Run one command line. */
  run(command: string) {
    this.send(command + '\n');
  }

  /**
   * Copy a file into the guest filesystem with uuencode/uudecode.
   * busybox and Alpine both ship uudecode.
   */
  async writeFile(path: string, data: Uint8Array) {
    const encoded = uuencode(data, path.split('/').pop() || 'upload.bin');
    await this.wait(120);
    this.run(`mkdir -p "${path.replace(/\/[^/]+$/, '')}"`);
    await this.wait(150);
    this.run(`cat > /tmp/z.uue <<'ZLINUX_EOF'\n${encoded}\nZLINUX_EOF`);
    await this.wait(Math.max(300, Math.ceil(data.length / 800) * 60));
    this.run(`cd "$(dirname '${path}')" && uudecode /tmp/z.uue && rm -f /tmp/z.uue`);
    await this.wait(250);
  }

  private wait(ms: number) {
    return new Promise((r) => setTimeout(r, ms));
  }

  async saveSnapshot(): Promise<ArrayBuffer | null> {
    if (!this.emulator) return null;
    try {
      return await this.emulator.save_state();
    } catch {
      return null;
    }
  }

  destroy() {
    try {
      this.emulator?.destroy();
    } catch {
      /* ignore */
    }
    this.emulator = null;
  }
}

const UU_ALPHABET = '`!"#$%&\'()*+,-./0123456789:;<=>?@ABCDEFGHIJKLMNOPQRSTUVWXYZ[\\]^_';

/** Minimal uuencode (unix format), which uudecode can read. */
export function uuencode(data: Uint8Array, name: string): string {
  const lines: string[] = [`begin 644 ${name}`];
  for (let i = 0; i < data.length; i += 45) {
    const slice = data.subarray(i, i + 45);
    const bytes = Array.from(slice);
    while (bytes.length % 3 !== 0) bytes.push(0);
    let line = UU_ALPHABET[slice.length & 0x3f];
    for (let j = 0; j < bytes.length; j += 3) {
      const a = bytes[j];
      const b = bytes[j + 1];
      const c = bytes[j + 2];
      line += UU_ALPHABET[(a >> 2) & 0x3f];
      line += UU_ALPHABET[((a << 4) | (b >> 4)) & 0x3f];
      line += UU_ALPHABET[((b << 2) | (c >> 6)) & 0x3f];
      line += UU_ALPHABET[c & 0x3f];
    }
    lines.push(line);
  }
  lines.push('`', 'end');
  return lines.join('\n');
}

export function bytesToText(bytes: Uint8Array): string {
  return new TextDecoder().decode(bytes);
}
