// The icon's images are PNGs, which resedit keeps as raw items (with .bin).
type RawIconItem = import('resedit').Data.RawIconItem;
const fs: typeof import('node:fs/promises') = require('node:fs/promises'),
  ResEdit: typeof import('resedit') = require('resedit');
async function embedIcon(executable: string, iconPath: string) {
  const exe = ResEdit.NtExecutable.from(await fs.readFile(executable), { ignoreCert: true });
  const resources = ResEdit.NtExecutableResource.from(exe),
    icon = ResEdit.Data.IconFile.from(await fs.readFile(iconPath));
  const groups = ResEdit.Resource.IconGroupEntry.fromEntries(resources.entries);
  for (const group of groups.length ? groups : [{ id: 1, lang: 1033 }])
    ResEdit.Resource.IconGroupEntry.replaceIconsForResource(
      resources.entries,
      group.id,
      group.lang,
      icon.icons.map(entry => entry.data)
    );
  resources.outputResource(exe);
  await fs.writeFile(executable, Buffer.from(exe.generate()));
  // Read back the PE resources: a valid ICO on disk alone does not prove that
  // Explorer and Windows shortcuts will receive the application's icon.
  const check = ResEdit.NtExecutableResource.from(ResEdit.NtExecutable.from(await fs.readFile(executable)));
  for (const group of ResEdit.Resource.IconGroupEntry.fromEntries(check.entries)) {
    const actual = group.getIconItemsFromEntries(check.entries);
    if (
      actual.length !== icon.icons.length ||
      actual.some(
        (entry, n) =>
          !entry.isRaw() ||
          !Buffer.from((entry as RawIconItem).bin).equals(
            Buffer.from((icon.icons[n].data as RawIconItem).bin)
          )
      )
    )
      throw Error('Packaged icon verification failed.');
  }
}
const toolExports = { embedIcon };
module.exports = toolExports;
export type Exports = typeof toolExports;
