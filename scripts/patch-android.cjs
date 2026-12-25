// Copies the keep-alive foreground service into the generated Capacitor Android project and
// adds the permissions and the service entry to its AndroidManifest.xml.
// Runs in CI after `npx cap add android`.
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const android = path.join(root, 'android', 'app', 'src', 'main');
const pkgDir = path.join(android, 'java', 'app', 'zlinux', 'browser');

if (!fs.existsSync(android)) {
  console.error('[android] run `npx cap add android` first');
  process.exit(1);
}

fs.mkdirSync(pkgDir, { recursive: true });
for (const name of ['ZKeepAliveService.java', 'MainActivity.java']) {
  fs.copyFileSync(path.join(root, 'android-app', name), path.join(pkgDir, name));
  console.log('[android] wrote', name);
}

const manifestPath = path.join(android, 'AndroidManifest.xml');
let manifest = fs.readFileSync(manifestPath, 'utf8');

const permissions = [
  'android.permission.FOREGROUND_SERVICE',
  'android.permission.FOREGROUND_SERVICE_DATA_SYNC',
  'android.permission.POST_NOTIFICATIONS',
  'android.permission.WAKE_LOCK',
];
for (const p of permissions) {
  if (!manifest.includes(p)) {
    manifest = manifest.replace('<application', `<uses-permission android:name="${p}" />\n    <application`);
  }
}

const service =
  '        <service\n' +
  '            android:name=".ZKeepAliveService"\n' +
  '            android:foregroundServiceType="dataSync"\n' +
  '            android:exported="false" />\n';

if (!manifest.includes('.ZKeepAliveService')) {
  manifest = manifest.replace('</application>', service + '    </application>');
}

fs.writeFileSync(manifestPath, manifest);
console.log('[android] manifest patched');
