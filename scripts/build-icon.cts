const fs: typeof import('node:fs/promises') = require('node:fs/promises'),
  path: typeof import('node:path') = require('node:path');
const sharp: typeof import('sharp') = require('sharp');
async function main() {
  const assets = path.resolve(__dirname, '../assets'),
    source = path.join(assets, 'icon.svg');
  const sizes = [16, 24, 32, 48, 64, 128, 256],
    images = await Promise.all(sizes.map(size => sharp(source).resize(size, size).png().toBuffer()));
  await sharp(source).resize(1024, 1024).png().toFile(path.join(assets, 'icon.png'));
  const header = Buffer.alloc(6 + 16 * sizes.length);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(sizes.length, 4);
  let offset = header.length;
  sizes.forEach((size, i) => {
    const at = 6 + i * 16;
    header[at] = header[at + 1] = size === 256 ? 0 : size;
    header.writeUInt16LE(1, at + 4);
    header.writeUInt16LE(32, at + 6);
    header.writeUInt32LE(images[i].length, at + 8);
    header.writeUInt32LE(offset, at + 12);
    offset += images[i].length;
  });
  await fs.writeFile(path.join(assets, 'icon.ico'), Buffer.concat([header, ...images]));
  // Linux desktops look icons up in the standard hicolor sizes (16 to 512 px). A lone 1024 px PNG lands in
  // hicolor/1024x1024, which many of them never search, so the app shows a blank icon. electron-builder
  // installs every "<size>x<size>.png" in this folder into its matching hicolor size.
  const linux = path.join(assets, 'icons'),
    linuxSizes = [16, 24, 32, 48, 64, 96, 128, 256, 512];
  await fs.mkdir(linux, { recursive: true });
  await Promise.all(
    linuxSizes.map(size =>
      sharp(source)
        .resize(size, size)
        .png()
        .toFile(path.join(linux, size + 'x' + size + '.png'))
    )
  );
  console.log(
    'Generated collection icon: PNG, Windows ICO sizes ' +
      sizes.join(', ') +
      ' and Linux sizes ' +
      linuxSizes.join(', ') +
      '.'
  );
}
main().catch(e => {
  console.error(e);
  process.exitCode = 1;
});
