# Z Linux

A real Linux machine in your browser. Z Linux boots a real x86 Linux kernel in WebAssembly (v86), and gives you a shell,
a screen, a file manager, an editor, a local open-source model and a real video tool (FFmpeg in WebAssembly).

It is a phone-first app. It installs as a PWA, and it also ships as an Android APK built by GitHub Actions.

- GitHub repository: https://github.com/zarifsharker4/z-linux
- Web build: `z-linux-web.zip` in GitHub Releases
- Android app: `z-linux.apk` in GitHub Releases

## What is real (checked in a real browser)

| Part | What runs | Checked |
| --- | --- | --- |
| Linux | Buildroot Linux 2.6.34 (i686), busybox userland, booted from a real ISO under the v86 x86 emulator | Yes |
| Terminal | xterm.js on the guest serial console | Yes: `uname -a`, `free`, `df -h`, `ls`, `mkdir`, `echo > file`, `cat` |
| Files | IndexedDB file manager; "-> Linux" writes the file into `/root` with uuencode/uudecode over the serial console | Yes: a file was written and read back in the guest |
| Persistence | Machine snapshot in IndexedDB, restored on reload | Yes: `/root/demo/a.txt` survived a reload |
| Video | FFmpeg 6 in WebAssembly, inside a Web Worker | Yes: rendered a real 4 s H.264 MP4 (75 KB) |
| Local model | MLC WebLLM (Qwen2.5 0.5B, Llama 3.2 1B, Qwen 1.5B, Llama 3.1 8B) on WebGPU | Not verified on real GPU hardware, see limits |
| API key | Any OpenAI-compatible endpoint, key kept in this browser | UI checked; a live reply needs the user's key |

## What does not work, and why

Z Linux does not fake anything. These limits are real:

1. **No `apt`, `pip`, `git`, `node`, Python or Ubuntu inside this Linux.**
   The image is small: a 3.7 MB RAM disk with busybox tools, no package manager, no configured network stack.
   Ubuntu in a browser emulator needs a multi-hundred-MB image, a much faster CPU than a phone has, and a virtual
   network. That is not in v1. Inside Linux use `sh`, `vi`, `sed`, `awk`, `grep`, `tar`, `gzip`, `wget`, `top`, `ps`.
   For heavy work the app gives working browser tools instead: FFmpeg for video and an LLM for text.
2. **A big local model cannot run on a phone.** A 7B+ model needs several GB of RAM and a strong GPU. Z Linux offers
   0.5B to 8B models, picks a small one for phones, and says so when WebGPU is missing. For big models, add an API key
   in Settings; the browser then talks to that provider directly.
3. **Background running is limited by the browser.** In the foreground the machine runs at full speed. When you switch
   away, Chrome on Android slows timers and can freeze the page. The machine state is saved before that, so nothing is
   lost, but a long command can pause. A web page cannot run a full x86 emulator as a true background service.
   Use "Keep screen awake" in Settings for long jobs.
4. **The Screen tab shows the guest VGA display.** The kernel console is on the serial port, so the graphical screen is
   mostly boot text. The terminal is the main way to use Linux.
5. **The Linux image is 32-bit and from 2014.** No 64-bit binaries, no modern glibc programs.

## How to use it

1. Open the site, or install the PWA, or install the APK.
2. Wait about 5 seconds. Linux boots, logs in as `root`, and shows `/root%`.
3. Type commands. The key bar has Ctrl, Esc, Tab, arrows, `|`, `-`, `/`, `~`, `*`, Home, End, Del, Paste, ^C, clear.
4. Tabs: Home, Terminal, Screen, Files, Video, Model. Settings and full screen are in the top bar.
5. Files: upload from the phone, then press "-> Linux" to put the file into `/root`.
6. Video: pick a file, choose a task (MP4, cut, resize, GIF, MP3, picture), press Render. The result goes to Files and
   can be downloaded or sent into Linux.
7. Model: the app detects the device and starts a small open model, or you paste an API key in Settings.
8. Settings: machine memory (32/64/128 MB), keep screen awake, save the Linux state now, reset Linux, remove the key,
   clear all app data.

```sh
uname -a
free
df -h
ls /root
vi /root/test.txt          # busybox vi: i to insert, Esc then :wq to save
tar -czf /root/etc.tgz /etc
```

## Phone, TV and desktop

- Phone first: the terminal fills the screen, 40 px key buttons, bottom tab bar, safe-area padding and `dvh` layout so
  the keyboard does not push the app away. Tested at 360x800.
- Desktop: same layout with wider padding. Tested at 1280x800.
- TV: at 900 px and above, tiles and tab bar get bigger, and every control is a real button with a visible focus ring, so
  a remote control can reach every action. Full screen is one button in the top bar.

## Development

```sh
npm install     # also downloads the open-source Linux image and BIOS files into public/
npm run dev     # http://localhost:3000
npm run build   # typecheck + production build into dist/
npm run preview # serve dist/
```

`npm install` runs `scripts/setup-assets.cjs`, which fetches:

- `linux.iso` (Buildroot Linux, from the open-source `copy/images` project) into `public/os/linux.iso`
- `seabios.bin` and `vgabios.bin` (from `copy/v86`) into `public/v86/`
- copies `v86.wasm` from `node_modules/v86/build/` into `public/v86/`
- generates the PWA icons with `scripts/gen-icons.cjs`

Binaries are not committed. The FFmpeg WebAssembly core (about 31 MB) is fetched from jsDelivr the first time you render
video, then stays in the browser cache.

## Build and release (GitHub Actions)

`.github/workflows/build.yml` runs on every push to `main`:

1. `web` job: install, typecheck, build, upload `z-linux-web.zip` and `dist`.
2. `android` job: Java 21 and the Android SDK, `npx cap add android`, `npx cap sync android`,
   `./gradlew assembleDebug`, upload `z-linux.apk`.
3. `release` job: create a GitHub Release with `z-linux-web.zip` and `z-linux.apk`.

The Android app is a Capacitor shell around the same web build: same UI, same features. It is debug-signed, so the
phone must allow "install unknown apps".

## Privacy

- No account, no server storage, no analytics in this code.
- Files live in the browser (IndexedDB). Linux runs in your tab.
- An API key is stored in `localStorage` on your device and used only for requests your browser sends to the provider you
  set.

## Credits and licences

- v86 x86 emulator: BSD-2-Clause, https://github.com/copy/v86
- Buildroot Linux image: https://github.com/copy/images
- xterm.js: MIT
- FFmpeg WebAssembly build (`@ffmpeg/core`): LGPL/GPL, see the FFmpeg licence for the enabled codecs
- MLC WebLLM: Apache-2.0; model licences from Hugging Face (Qwen, Llama)
- React, Vite, Capacitor: MIT
- Z Linux app code: MIT (see LICENSE)
