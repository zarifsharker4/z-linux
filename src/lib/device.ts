export type DeviceInfo = {
  cores: number;
  memoryGb: number | null;
  webgpu: boolean;
  wasmSimd: boolean;
  storageQuotaGb: number | null;
  saveData: boolean;
  mobile: boolean;
};

export type ModelChoice = {
  id: string;
  name: string;
  size: string;
  note: string;
};

/** Real MLC models that WebLLM can run in the browser with WebGPU. */
export const LOCAL_MODELS: ModelChoice[] = [
  { id: 'Qwen2.5-0.5B-Instruct-q4f16_1-MLC', name: 'Qwen2.5 0.5B Instruct (WebGPU)', size: '~350 MB', note: 'Fastest. Good for phones with 4 GB RAM.' },
  { id: 'Llama-3.2-1B-Instruct-q4f32_1-MLC', name: 'Llama 3.2 1B Instruct (WebGPU)', size: '~700 MB', note: 'Small general model.' },
  { id: 'Qwen2.5-1.5B-Instruct-q4f16_1-MLC', name: 'Qwen2.5 1.5B Instruct (WebGPU)', size: '~1.0 GB', note: 'Better answers. Needs 6 GB+ RAM.' },
  { id: 'Llama-3.1-8B-Instruct-q4f32_1-MLC', name: 'Llama 3.1 8B Instruct (WebGPU)', size: '~4.5 GB', note: 'Desktop only. Needs 12 GB+ RAM.' },
];

export async function detectDevice(): Promise<DeviceInfo> {
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  let webgpu = false;
  try {
    const gpu = (navigator as unknown as { gpu?: { requestAdapter: () => Promise<unknown> } }).gpu;
    webgpu = !!gpu && !!(await gpu.requestAdapter());
  } catch {
    webgpu = false;
  }
  let wasmSimd = false;
  try {
    wasmSimd = WebAssembly.validate(
      new Uint8Array([
        0, 97, 115, 109, 1, 0, 0, 0, 1, 5, 1, 96, 0, 1, 123, 3, 2, 1, 0, 10, 10, 1, 8, 0, 65, 0, 253, 15, 26, 11,
      ]),
    );
  } catch {
    wasmSimd = false;
  }
  let quota: number | null = null;
  try {
    const e = await navigator.storage?.estimate?.();
    if (e?.quota) quota = e.quota / 1024 ** 3;
  } catch {
    quota = null;
  }
  return {
    cores: navigator.hardwareConcurrency || 2,
    memoryGb: nav.deviceMemory ?? null,
    webgpu,
    wasmSimd,
    storageQuotaGb: quota,
    saveData: !!nav.connection?.saveData,
    mobile: /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent),
  };
}

/** Pick the largest local model that fits the device. */
export function pickModel(d: DeviceInfo): ModelChoice | null {
  if (!d.webgpu) return null;
  const ram = Math.min(d.memoryGb ?? 4, 8);
  const quota = d.storageQuotaGb ?? 1;
  if (d.mobile) return LOCAL_MODELS[0];
  if (ram >= 8 && d.cores >= 6 && quota > 3) return LOCAL_MODELS[2];
  if (ram >= 4 && quota > 2) return LOCAL_MODELS[1];
  return LOCAL_MODELS[0];
}

export type RemoteConfig = {
  baseUrl: string;
  apiKey: string;
  model: string;
};

export const DEFAULT_REMOTE: RemoteConfig = {
  baseUrl: 'https://api.openai.com/v1',
  apiKey: '',
  model: 'gpt-4o-mini',
};

export const SETTINGS_KEY = 'zlinux.settings.v1';

export type Settings = {
  remote: RemoteConfig;
  autoModel: boolean;
  localModel: string;
  memoryMb: number;
  keepAwake: boolean;
  /** Which real Linux image v86 boots. */
  image: 'alpine' | 'buildroot';
};

export function loadSettings(): Settings {
  const fallback: Settings = {
    remote: DEFAULT_REMOTE,
    autoModel: true,
    localModel: LOCAL_MODELS[0].id,
    memoryMb: 128,
    keepAwake: true,
    image: 'alpine',
  };
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as Partial<Settings>;
    return { ...fallback, ...parsed, remote: { ...fallback.remote, ...(parsed.remote ?? {}) } };
  } catch {
    return fallback;
  }
}

export function saveSettings(s: Settings) {
  localStorage.setItem(SETTINGS_KEY, JSON.stringify(s));
}
