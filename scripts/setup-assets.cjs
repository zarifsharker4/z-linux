// Fetches the open-source machine assets (Linux images, BIOS, v86 wasm) into public/.
// They are not in git: binaries stay out of the repository.
const fs = require('fs');
const path = require('path');
const https = require('https');

const root = path.join(__dirname, '..');
const files = [
  {
    url: 'https://dl-cdn.alpinelinux.org/alpine/v3.20/releases/x86/alpine-virt-3.20.0-x86.iso',
    dest: 'public/os/alpine-virt.iso',
    note: 'Alpine Linux 3.20 i686 live ISO (real apk package manager)',
  },
  {
    url: 'https://cdn.jsdelivr.net/gh/copy/images@master/linux.iso',
    dest: 'public/os/linux.iso',
    note: 'Buildroot Linux 2.6.34 ISO (open source, from the copy/images project)',
  },
  {
    url: 'https://cdn.jsdelivr.net/gh/copy/v86@master/bios/seabios.bin',
    dest: 'public/v86/seabios.bin',
    note: 'SeaBIOS',
  },
  {
    url: 'https://cdn.jsdelivr.net/gh/copy/v86@master/bios/vgabios.bin',
    dest: 'public/v86/vgabios.bin',
    note: 'VGA BIOS',
  },
];

function download(url, dest) {
  return new Promise((resolve, reject) => {
    const out = fs.createWriteStream(dest);
    https
      .get(url, { headers: { 'user-agent': 'z-linux-build' } }, (res) => {
        if (res.statusCode === 301 || res.statusCode === 302) {
          out.close();
          return download(res.headers.location, dest).then(resolve, reject);
        }
        if (res.statusCode !== 200) {
          out.close();
          fs.unlinkSync(dest);
          return reject(new Error(`HTTP ${res.statusCode} for ${url}`));
        }
        res.pipe(out);
        out.on('finish', () => out.close(resolve));
      })
      .on('error', (err) => {
        try {
          out.close();
          fs.unlinkSync(dest);
        } catch {
          /* ignore */
        }
        reject(err);
      });
  });
}

async function main() {
  const wasmSrc = path.join(root, 'node_modules', 'v86', 'build', 'v86.wasm');
  if (fs.existsSync(wasmSrc)) {
    fs.mkdirSync(path.join(root, 'public', 'v86'), { recursive: true });
    fs.copyFileSync(wasmSrc, path.join(root, 'public', 'v86', 'v86.wasm'));
    console.log('[assets] v86.wasm copied');
  } else {
    console.warn('[assets] node_modules/v86 not installed yet; run npm install again');
  }

  for (const f of files) {
    const dest = path.join(root, f.dest);
    if (fs.existsSync(dest) && fs.statSync(dest).size > 1024) {
      console.log('[assets] have', f.dest);
      continue;
    }
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    console.log('[assets] downloading', f.url);
    await download(f.url, dest);
    console.log('[assets] wrote', f.dest, fs.statSync(dest).size, 'bytes');
  }
}

main().catch((err) => {
  console.error('[assets] failed:', err.message);
  process.exitCode = 1;
});
