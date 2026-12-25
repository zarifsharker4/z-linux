# Z Linux

A real Linux machine in your browser. Z Linux boots a real x86 Linux kernel in WebAssembly (v86), gives you a shell,
a screen, a file manager, an editor, a local open-source model, and a real video tool (FFmpeg in WebAssembly).
It is also the client for a real 64-bit Linux machine (GitHub Codespaces) that runs OpenCode 2.6.7.

- Live app: https://zarifsharker4.github.io/z-linux/
- Web build: `z-linux-web.zip` in GitHub Releases
- Android app: `z-linux.apk` in GitHub Releases

## Real OpenCode 2.6.7 on your own Codespace

OpenCode needs a real 64-bit Linux machine. v86 cannot do that, so the Codespace does it, and the app only shows its
web screen. Your files, videos and renders stay on your own device; we store nothing.

1. Open https://github.com/zarifsharker4/z-linux on a computer.
2. Press **Code**, then the **Codespaces** tab, then **Create codespace on main**.
3. Wait about 2 minutes. `.devcontainer/devcontainer.json` runs `scripts/codespace-setup.sh`, which installs OpenCode
   2.6.7 with the official installer and starts `opencode serve` on port 4096 (password `zlinux-codespace`, or the
   `OPENCODE_PASSWORD` value you set).
4. In the Codespace, open the **Ports** tab, right-click port 4096, then **Port Visibility**, then **Public**.
5. In the Codespace terminal run `opencode pair` and copy the `https://...` link.
6. In the Z Linux app open the **OpenCode** tab, paste the link, press **Open OpenCode**.

On a phone browser the same steps work: open github.com in the browser, use the Codespaces menu, then the Ports tab.
The pairing link works once and expires in 5 minutes. After that the saved address opens straight in.

## What is real

| Part | What runs | Checked in a browser |
| --- | --- | --- |
| Linux | Alpine Linux 3.20.0 (i686, real `apk`) or Buildroot 2.6.34, booted from a real ISO under v86 | Yes |
| Terminal | xterm.js connected to the guest serial console | Yes: `cat /etc/alpine-release`, `apk --version`, `uname -a`, `ls` |
| OpenCode | The real OpenCode 2.6.7 web UI from a 64-bit machine, in a desktop window inside the app | Yes: signed in with a pairing link and showed the session and the model list |
| Files | Browser IndexedDB file manager; "→ Linux" copies the file into the guest with uuencode/uudecode | Yes |
| Persistence | Machine state is snapshotted into IndexedDB and restored on reload | Yes |
| Video | FFmpeg 6 compiled to WebAssembly, in a Web Worker | Yes: rendered a real 4 s H.264 MP4 |
| Local model | MLC WebLLM (Qwen2.5 0.5B / Llama 3.2 1B / Qwen 1.5B / Llama 3.1 8B) over WebGPU | Not verified on real hardware |

## What is not real, or not possible

1. **Ubuntu cannot run inside v86.** v86 emulates 32-bit x86 only and Ubuntu is 64-bit only. The in-app Linux is
   Alpine 3.20 i686, a real distribution with a real package manager.
2. **The in-app guest has no internet yet.** The old public v86 relay is offline. We configured a live wisp relay, the
   guest gets `eth0`, but DHCP does not complete, so `apk update` only reads the 100 packages on the ISO and
   `apk add ffmpeg` fails. A relay of our own is needed. The working FFmpeg is the WebAssembly one in the Video tab.
3. **A big local model cannot run on a phone.** Add an API key in Settings for a hosted model.
4. **Background running is limited by the browser.** The Android APK has a foreground service so the page is not frozen
   at once, but Android can still stop a WebView. That service is not tested on a real phone.

## How to use it

1. Open the site, install the PWA, or install the APK.
2. Wait ~30 seconds. Alpine boots, logs in as `root`, and shows `localhost:~#`.
3. Tabs: Home, Terminal, Screen, Files, Video, OpenCode, Model. Settings and full screen are in the top bar.
4. OpenCode: paste the pairing link from your Codespace, then use the desktop window. Use −, the percentage and + to
   zoom, and scroll inside the window.
5. Video: pick a file, choose a task, press Render. The output goes into Files.
6. Files: upload from the phone, then press "→ Linux".

## Phone, TV and desktop

- Phone first: the terminal fills the screen, 40 px key buttons, bottom tab bar with seven tabs that share the width,
  safe-area padding, `dvh` layout, and no sideways scroll at 360 px (checked: page width 360 = screen width 360).
- Desktop: same layout, wider padding.
- TV: at 900 px and above the tiles and tab bar get bigger, and every control is a real button with a visible focus ring.

## Development

```sh
npm install     # also downloads the Linux images and BIOS files into public/
npm run dev     # http://localhost:3000
npm run build   # typecheck + production build into dist/
```

`npm install` runs `scripts/setup-assets.cjs`, which fetches `alpine-virt.iso` (Alpine 3.20, 49 MB), `linux.iso`
(Buildroot), `seabios.bin`, `vgabios.bin`, copies `v86.wasm`, and generates the PWA icons. Binaries are not committed.

## Build and release (GitHub Actions)

`.github/workflows/build.yml` runs on every push to `main`:

1. `web` job: install, typecheck, build, upload `z-linux-web.zip` and `dist`.
2. `pages` job: deploy `dist` to GitHub Pages.
3. `android` job: Java 17, `npx cap add android`, `npx cap sync android`, `node scripts/patch-android.cjs` (adds the
   keep-alive foreground service), `./gradlew assembleDebug`, upload `z-linux.apk`.
4. `release` job: create a GitHub Release with `z-linux-web.zip` and `z-linux.apk`.

## Privacy

- No account, no server-side storage, no analytics in this code.
- Files live in the browser (IndexedDB). Linux runs in your tab.
- The OpenCode address and the pairing link stay in `localStorage` on your device.
- An API key is stored in `localStorage` and used only for the requests your browser makes to the provider you set.

## Credits and licences

- v86 x86 emulator: BSD-2-Clause, https://github.com/copy/v86
- Alpine Linux: https://alpinelinux.org
- OpenCode: https://opencode.ai (MIT), installed with the official installer
- xterm.js: MIT
- FFmpeg (WebAssembly build `@ffmpeg/core`): LGPL/GPL, see the FFmpeg licence for the enabled codecs
- MLC WebLLM and the models: Apache-2.0 engine, model licences from Hugging Face
- React, Vite, Capacitor: MIT
- Z Linux app code: MIT (see LICENSE)
