# Z Linux

One web app: https://zarifsharker4.github.io/z-linux/

It opens a full-screen GitHub sign-in box. When you sign in, it starts your own GitHub Codespace on
`zarifsharker4/z-linux`, which is a real 64-bit Linux, and installs and starts **OpenCode 2.6.7** there with no
commands to type. Then it shows the real OpenCode Web UI in a desktop window inside the app.

If the cloud machine cannot be reached (asleep, timed out, free hours used up, no network), one button switches the app
to **device mode**. Device mode runs inside the browser: Alpine Linux in v86, and FFmpeg video rendering in WebAssembly.
Files stay in the browser.

## The truth about where things run

- OpenCode runs on the 64-bit Codespace machine. This browser is only its screen. The browser is not 64-bit Linux.
- The in-app Linux (Alpine 3.20 i686) is 32-bit, runs in WebAssembly, and has no internet inside.

## Sign-in

- A GitHub personal access token is accepted in the box. It needs the `codespace` scope (classic) or Codespaces read/write
  plus repository read (fine-grained).
- A GitHub device-flow sign-in is built in and opens with **Use a GitHub code**. It needs the client ID of a GitHub OAuth
  app; without a client ID it cannot start. The token is stored in `localStorage`, and there is a sign-out button.

## Codespace

`.devcontainer/devcontainer.json` runs `scripts/codespace-setup.sh` on create and on every start. The script installs
OpenCode with the official installer, sets hostname `0.0.0.0`, port `4096`, password `zlinux-codespace` (or
`OPENCODE_PASSWORD`), and starts it. The app makes port 4096 public with the GitHub API and waits until it answers.

## Device mode

- Terminal: Alpine Linux 3.20 (i686) in v86, real `apk` and busybox, no guest internet.
- Video: FFmpeg 6 in WebAssembly, real MP4/GIF/MP3 output.
- Files: IndexedDB in this browser. Model: MLC WebLLM with WebGPU.

The Linux image (49 MB) is downloaded only when you open the Terminal or Screen tab. First view before that is about
0.26 MB.

## Development

```sh
npm install     # downloads the Linux images and BIOS files into public/
npm run dev     # http://localhost:3000
npm run build   # typecheck + build into dist/
```

GitHub Actions builds the web app, deploys it to Pages, and adds `z-linux-web.zip` to a release. There is no APK now.

## Privacy

No account of ours, no server of ours, no analytics. The GitHub token stays in this browser and goes only to GitHub.
Files and renders stay on your device.

## Credits

v86 (BSD-2-Clause), Alpine Linux, OpenCode (MIT), xterm.js (MIT), FFmpeg WebAssembly, MLC WebLLM, React, Vite.
Z Linux app code: MIT.
