/**
 * Copies the APK built by `npm run android:build` into daftar/android-release/ under a clear name and
 * writes its SHA-256 next to it. Fails when no APK was built — it never invents an artifact.
 *
 *   node scripts/collect-android-release.mjs            release build
 *   node scripts/collect-android-release.mjs --debug    debug build (used by the device tests)
 */
import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const profile = process.argv.includes('--debug') ? 'debug' : 'release';
const outputs = join(root, 'src-tauri', 'gen', 'android', 'app', 'build', 'outputs', 'apk');

/** Every .apk below a folder. */
function apksIn(dir) {
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? apksIn(join(dir, e.name)) : e.name.endsWith('.apk') ? [join(dir, e.name)] : []));
}

const built = apksIn(outputs).filter((p) => p.replaceAll('\\', '/').includes(`/${profile}/`));
if (built.length === 0) {
  console.error(`No ${profile} APK found under ${outputs}. Build it first: npm run android:build${profile === 'debug' ? ' -- --debug' : ''}`);
  process.exit(1);
}
// the universal APK installs on every phone; fall back to whatever single-ABI build exists
const source = built.find((p) => p.includes('universal')) ?? built[0];
if (/unsigned/.test(source)) {
  console.error(`${source} is unsigned and cannot be installed. See docs/ANDROID.md → «امضای نسخه انتشار».`);
  process.exit(1);
}

const conf = JSON.parse(readFileSync(join(root, 'src-tauri', 'tauri.android.conf.json'), 'utf8'));
const version = conf.version ?? JSON.parse(readFileSync(join(root, 'src-tauri', 'tauri.conf.json'), 'utf8')).version;
const signedForRelease = existsSync(join(root, 'src-tauri', 'gen', 'android', 'keystore.properties'));
// an APK signed with the throw-away debug key must never be mistaken for the published one
const suffix = profile === 'debug' ? '-debug' : signedForRelease ? '' : '-test-signed';
const name = `Daftar-${version}-android${suffix}.apk`;

const outDir = join(root, 'android-release');
mkdirSync(outDir, { recursive: true });
const target = join(outDir, name);
copyFileSync(source, target);
const sha256 = createHash('sha256').update(readFileSync(target)).digest('hex');
writeFileSync(join(outDir, name.replace(/\.apk$/, '.sha256')), `${sha256}  ${name}\n`);

console.warn(`APK      ${target}`);
console.warn(`from     ${source}`);
console.warn(`size     ${(statSync(target).size / 1024 / 1024).toFixed(1)} MB`);
console.warn(`SHA-256  ${sha256}`);
if (profile === 'release' && !signedForRelease) console.warn('signing  debug key (test build — not for publishing)');
