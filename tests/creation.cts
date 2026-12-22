const { tidy }: import('./tidy.cts').Exports = require('./tidy.cts');
const { _electron: electron }: typeof import('playwright') = require('playwright'),
  fs: typeof import('node:fs/promises') = require('node:fs/promises'),
  path: typeof import('node:path') = require('node:path'),
  assert: typeof import('node:assert/strict') = require('node:assert/strict');
async function main() {
  const root = path.resolve(__dirname, '..'),
    run = tidy(path.join(root, 'test-output', 'creation-' + Date.now()));
  await fs.mkdir(run, { recursive: true });
  const env = {
    ...process.env,
    SLOTFORGE_WORKSPACE: path.join(run, 'workspace'),
    SLOTFORGE_TEST_PROFILE: path.join(run, 'profile'),
    SLOTFORGE_EXPORT_DIR: path.join(run, 'exports')
  };
  delete (env as NodeJS.ProcessEnv).ELECTRON_RUN_AS_NODE;
  const launch = () =>
    electron.launch({
      executablePath: process.env.SLOTFORGE_TEST_EXE || require('electron'),
      args: process.env.SLOTFORGE_TEST_EXE ? [] : [root],
      env
    });
  let app = await launch(),
    page = await app.firstWindow();
  const errors: string[] = [];
  page.on('pageerror', e => errors.push(e.message));
  const done = () => page.locator('#dialog [data-action="close"]').last().click();
  const state = () => page.evaluate(() => JSON.parse(JSON.stringify(Studio.project.items)));
  const select = async (n: number) => page.evaluate(n => Studio.select([Studio.project.items[n].id]), n);
  const edit = async (selector: string, value: string) => {
    await page.locator(selector).fill(value);
    await page.locator(selector).press('Tab');
  };
  const layer = async (n: string | number) =>
    page.locator('#group-elements [data-group-item="' + n + '"]').click();
  try {
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].showInactive());
    await page.waitForFunction(() => window.Studio?.ready);
    await page.locator('#workshop [data-ws="blank"]').click();
    const font = {
      family: 'sf-font-creation-test',
      name: 'Test embedded Arial',
      data:
        'data:font/ttf;base64,' +
        (await fs.readFile(process.env.TEST_FONT || 'C:/Windows/Fonts/arial.ttf')).toString('base64')
    };
    await page.evaluate(async f => {
      project.fonts.push(f);
      await Art.loadFonts(activeFonts());
    }, font);
    await page.locator('[data-action="shapes"]').click();
    await page.locator('[data-action="number-template"]').click();
    await page.locator('#number-font').selectOption(font.family);
    await page.locator('#number-text').fill('<bad>');
    assert.ok(await page.locator('#number-add').isDisabled());
    await page.locator('#number-text').fill('27');
    await page.locator('#number-count').selectOption('2');
    await page.screenshot({ path: path.join(run, 'number-template.png') });
    await page.locator('#number-add').click();
    assert.equal(await page.evaluate(() => Studio.project.fonts[0].family), font.family);
    let pair = await state();
    assert.equal(pair.length, 2);
    assert.equal(pair[0].kind, 'group');
    assert.equal(pair[0].children[1].text, '27');
    assert.equal(pair[1].x - pair[0].x - pair[0].w, 3);
    assert.equal(pair[0].flipX, false);
    assert.equal(pair[1].flipX, false);
    assert.notEqual(pair[0].id, pair[1].id);
    await select(0);
    await page.locator('[data-action="edit-group"]').click();
    await layer(1);
    await edit('#group-text', '99');
    assert.deepEqual(await state(), pair);
    await page.locator('#group-undo').click();
    assert.equal(await page.locator('#group-text').inputValue(), '27');
    await page.locator('#group-redo').click();
    assert.equal(await page.locator('#group-text').inputValue(), '99');
    await page.locator('#group-fill').fill('#245cc3');
    await page.locator('#group-fill').dispatchEvent('change');
    await page.screenshot({ path: path.join(run, 'group-editor.png') });
    await page.locator('#group-apply').click();
    let edited = await state();
    assert.equal(edited[0].children[1].text, '99');
    assert.equal(edited[0].children[1].fill, '#245cc3');
    assert.deepEqual(edited[1], pair[1]);
    assert.equal(edited[0].w, pair[0].w);
    await page.keyboard.press('Control+z');
    assert.deepEqual(await state(), pair);
    await page.keyboard.press('Control+Shift+z');
    await select(0);
    await page.locator('[data-action="edit-group"]').click();
    await layer(1);
    await edit('#group-text', '123');
    await done();
    assert.deepEqual(await state(), edited);
    // Locked elements and invalid values cannot mutate the project or apply a partial edit.
    await page.locator('[data-action="edit-group"]').click();
    await layer(1);
    await page.locator('#group-lock').click();
    assert.ok(await page.locator('#group-text').isDisabled());
    await page.locator('#group-lock').click();
    await edit('#group-w', '0');
    assert.ok(await page.locator('#group-apply').isDisabled());
    await edit('#group-w', '9');
    assert.ok(await page.locator('#group-apply').isEnabled());
    await done();
    // Edit a nested group with resized, rotated and mirrored ancestors; keep outer metadata intact.
    await page.evaluate(() => {
      const i = Studio.project.items[0],
        g = DM.group([i]);
      Object.assign(g, {
        w: 36,
        h: 27,
        rotation: 23,
        flipX: true,
        carPositions: { side: { x: 30, y: 12 } },
        name: 'Nested race decal'
      });
      Studio.project.items[0] = g;
      Studio.select([g.id]);
    });
    const nested = (await state())[0];
    await page.locator('[data-action="edit-group"]').click();
    await page.locator('#group-enter').click();
    await layer(1);
    await edit('#group-text', '8');
    await page.locator('#group-add-rect').click();
    await edit('#group-name', 'Accent');
    await edit('#group-h', '1');
    await page.locator('#group-remove').click();
    await page.locator('#group-undo').click();
    assert.equal(await page.locator('#group-elements button').count(), 3);
    await layer(2);
    await page.locator('#group-remove').click();
    await page.locator('#group-apply').click();
    const modified = (await state())[0];
    assert.equal(modified.children[0].children[1].text, '8');
    for (const k of ['id', 'w', 'h', 'x', 'y', 'rotation', 'flipX', 'carPositions', 'baseW', 'baseH'])
      assert.deepEqual(modified[k], nested[k]);
    await page.locator('[data-action="edit-group"]').click();
    await page.locator('#group-enter').click();
    await layer(1);
    await page.locator('#group-remove').click();
    assert.equal(await page.locator('#group-elements button').count(), 1);
    assert.ok(await page.locator('#group-remove').isDisabled());
    await done();
    await page.locator('#ctx-more').click();
    await page.locator('#ctx-menu [data-action="save-decal"]').click();
    await page.locator('#save-decal-confirm').click();
    await page.waitForFunction(() => !document.querySelector('#dialog')!.open);
    await page.locator('[data-action="export-pack"]').first().click();
    await page.locator('.collection-item').first().waitFor();
    await page.locator('#collection-all').click();
    await page.locator('#collection-confirm').click();
    await page.waitForFunction(() =>
      document.querySelector('#toast')!.textContent.startsWith('Decals exported')
    );
    const pack = JSON.parse(
      await fs.readFile(path.join(run, 'exports', 'Nested race decal.sfdecal'), 'utf8')
    );
    assert.equal(pack.decals[0].art.children[0].children[1].text, '8');
    await page.evaluate(() => {
      Studio.project.name = 'Editable racing numbers';
    });
    await page.evaluate(() => Studio.exportPDF(false, true));
    const m = await import('mupdf'),
      doc = m.Document.openDocument(
        await fs.readFile(path.join(run, 'exports', 'Editable racing numbers.pdf')),
        'application/pdf'
      ),
      sheet = doc.loadPage(0);
    let images = 0,
      paths = 0,
      texts = 0;
    const dev = new m.Device({
      fillImage() {
        images++;
      },
      fillPath() {
        paths++;
      },
      fillText() {
        texts++;
      }
    });
    sheet.run(dev, m.Matrix.identity);
    dev.close();
    dev.destroy();
    const size = sheet.getBounds();
    sheet.destroy();
    doc.destroy();
    assert.equal(images, 0);
    assert.ok(paths > 0);
    assert.ok(texts > 0);
    assert.ok(Math.abs(size[2] - (210 / 25.4) * 72) < 1);
    await page.evaluate(() => Studio.flush());
    await app.close();
    app = await launch();
    page = await app.firstWindow();
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].showInactive());
    await page.waitForFunction(() => window.Studio?.ready);
    await select(0);
    assert.deepEqual((await state())[0], modified);
    await page.locator('[data-action="edit-group"]').click();
    await page.locator('#group-enter').click();
    await layer(1);
    assert.equal(await page.locator('#group-text').inputValue(), '8');
    await done();
    await page.locator('[data-action="theme-light"]').click();
    await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].setSize(1100, 800));
    await page.locator('[data-action="edit-group"]').click();
    await page.locator('#group-enter').click();
    await layer(1);
    await page.screenshot({ path: path.join(run, 'group-editor-light-1100.png') });
    assert.ok(await page.locator('#group-apply').isVisible());
    await done();
    // Large matching pairs use a new A4 page instead of overflowing the paper.
    await page.evaluate(() => {
      Studio.project.margin = 40;
    });
    await page.locator('[data-action="shapes"]').click();
    await page.locator('[data-action="number-template"]').click();
    await page.locator('#number-w').fill('125');
    await page.locator('#number-count').selectOption('2');
    await page.locator('#number-add').click();
    const large = (await state()).slice(-2);
    assert.equal(large[0].page, 0);
    assert.equal(large[1].page, 1);
    assert.equal(await page.evaluate(() => Studio.project.pages), 2);
    assert.deepEqual(errors, []);
    console.log(
      JSON.stringify(
        {
          run,
          pdf: { images, paths, texts },
          checks:
            'editable templates, independent pairs, local and sheet undo, cancellation, locks, validation, nested transforms, add/remove, library pack, vector PDF, restart, A4 page overflow',
          errors
        },
        null,
        2
      )
    );
  } catch (e) {
    console.log(
      await page.evaluate(() => ({
        dialog: document.querySelector('#dialog-error')?.textContent,
        toast: document.querySelector('#toast')?.textContent
      }))
    );
    throw e;
  } finally {
    await app.close();
  }
}
main().catch(e => {
  console.error(e);
  process.exit(1);
});
