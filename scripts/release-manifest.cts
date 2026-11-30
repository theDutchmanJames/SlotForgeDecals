const fs: typeof import('node:fs') = require('node:fs'),
  path: typeof import('node:path') = require('node:path'),
  crypto: typeof import('node:crypto') = require('node:crypto'),
  assert: typeof import('node:assert/strict') = require('node:assert/strict');
function installerNames(version: string, platform: string, arch: string) {
  assert(/^\d+\.\d+\.\d+$/.test(version), 'Expected a stable numeric version');
  assert(['windows', 'mac', 'linux'].includes(platform), 'Unsupported platform');
  assert(
    ['x64', 'arm64'].includes(arch) && !(platform === 'windows' && arch !== 'x64'),
    'Unsupported architecture'
  );
  // Windows ships a portable EXE and an NSIS setup installer; Mac a DMG installer and portable ZIP; Linux a portable AppImage and DEB installer.
  if (platform === 'windows')
    return ['Portable', 'Setup'].map(kind => `SlotForgeDecals-${version}-${kind}-${arch}.exe`);
  return (platform === 'mac' ? ['dmg', 'zip'] : ['AppImage', 'deb']).map(
    ext =>
      `SlotForgeDecals-${version}-${platform}-${platform === 'linux' && arch === 'x64' ? (ext === 'deb' ? 'amd64' : 'x86_64') : arch}.${ext}`
  );
}
if (require.main === module) {
  const [platform, arch] = process.argv.slice(2),
    version = require('../package.json').version,
    dir = path.resolve('dist', `v${version}`);
  const lines = installerNames(version, platform, arch).map(name => {
    const bytes = fs.readFileSync(path.join(dir, name));
    assert(bytes.length > 0, `Empty installer: ${name}`);
    return crypto.createHash('sha256').update(bytes).digest('hex') + '  ' + name;
  });
  fs.writeFileSync(path.join(dir, `SHA256SUMS-${platform}-${arch}.txt`), lines.join('\n') + '\n');
}
const toolExports = { installerNames };
module.exports = toolExports;
export type Exports = typeof toolExports;
