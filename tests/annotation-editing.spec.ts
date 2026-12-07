import { expect, test, type Page } from '@playwright/test';
import { ready, view, save, headerAction } from './helpers';
import { freshProject, makeBody, type Project } from '../src/model/project';
import { readFile } from 'node:fs/promises';

async function setup(page: Page) {
  const body = makeBody(600, 400, 20);
  const project: Project = {
    ...freshProject(),
    bodies: [body],
    guides: [
      {
        id: 'guide',
        mode: 'guide',
        plane: 'XY',
        angle: 0,
        length: 250,
        anchor: { point: [150, 180, 20] },
        direction: [1, 0, 0],
      },
      {
        id: 'free',
        mode: 'free',
        plane: 'XY',
        angle: 0,
        length: 200,
        anchor: { point: [150, 270, 20] },
        endAnchor: { point: [350, 270, 20] },
      },
    ],
    dimensions: [
      { id: 'extent', bodyId: body.id, axis: 'x', from: 'min', to: 'max' },
      {
        id: 'points',
        kind: 'points',
        start: { point: [100, 100, 20] },
        end: { point: [500, 100, 20] },
        fallback: [
          [100, 100, 20],
          [500, 100, 20],
        ],
        axis: 'distance',
        offset: [0, -50, 0],
        normal: [0, 0, 1],
      },
    ],
  };
  await ready(page);
  await page.getByTestId('project-file').setInputFiles({
    name: 'annotations.nivo',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(project)),
  });
  await expect(page.getByTestId('dimension-3d')).toHaveCount(2);
  await view(page, [body]);
  return project;
}
async function labelClick(page: Page, id: string, double = false) {
  const label = page.locator(`.model-dimensions [data-dimension="${id}"] .dimension-label`);
  const b = (await label.boundingBox())!;
  if (double) await page.mouse.dblclick(b.x + b.width / 2, b.y + b.height / 2);
  else await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
}
async function browserTab(page: Page, name: string) {
  if (
    (await page
      .getByRole('complementary', { name: 'Mallilista' })
      .getAttribute('data-expanded')) === 'false'
  )
    await page.getByRole('button', { name: 'Näytä mallilista', exact: true }).press('Enter');
  await page
    .getByRole('complementary', { name: 'Mallilista' })
    .getByRole('button', { name: new RegExp(`^${name} `) })
    .click();
}

test('dimension labels stay upright, rotate independently and keep their style on paper and reload', async ({
  page,
}, info) => {
  const original = await setup(page);
  const group = page.locator('.model-dimensions [data-dimension="extent"]');
  const label = group.locator('.dimension-label');
  await expect(label).toHaveAttribute('transform', /rotate\(0\)/);
  await expect(group.locator('.dimension-extension')).toHaveAttribute('d', /M.+L/);
  await labelClick(page, 'extent');
  const angle = page.getByRole('spinbutton', { name: 'Mittatekstin kierto', exact: true });
  await angle.fill('22.5');
  await angle.press('Enter');
  await expect(label).toHaveAttribute('transform', /rotate\(22.5\)/);
  await headerAction(page, 'Peru');
  await expect(label).toHaveAttribute('transform', /rotate\(0\)/);
  await headerAction(page, 'Palauta');
  const settings = page.getByLabel('Asetukset', { exact: true });
  const more = page.getByRole('button', { name: 'Lisää toimintoja', exact: true });
  const nested = !(await settings.isVisible());
  if (nested) await more.click();
  await settings.click();
  await page.getByRole('combobox', { name: 'Dimensioiden viivatyyli' }).selectOption('solid');
  await expect(group.locator('.dimension-extension')).toHaveAttribute('d', '');
  await page.getByRole('combobox', { name: 'Dimensioiden viivatyyli' }).selectOption('drafting');
  await settings.click();
  if (nested) await more.click();
  await view(page, original.bodies, 'front');
  await expect(label).toHaveAttribute('transform', /rotate\(22.5\)/);
  await page.screenshot({ path: info.outputPath('dimension-rotated.png') });
  await page.getByRole('button', { name: 'Mittakuva', exact: true }).click();
  const printed = page.locator('.drawing-paper [data-dimension="extent"]');
  await expect(printed.locator('.dimension-label')).toHaveAttribute('transform', /rotate\(22.5\)/);
  await printed.locator('text').dblclick();
  await angle.fill('0');
  await angle.press('Enter');
  await expect(printed.locator('.dimension-label')).toHaveAttribute('transform', /rotate\(0\)/);
  await page.screenshot({ path: info.outputPath('dimension-print.png') });
  const svgDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Vie SVG-mittakuva', exact: true }).click();
  const svg = await readFile((await (await svgDownload).path())!, 'utf8');
  expect(svg).toContain('class="dimension-extension"');
  expect(svg).toContain('rotate(0)');
  const pdfDownload = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Vie PDF', exact: true }).click();
  expect(await readFile((await (await pdfDownload).path())!, 'latin1')).toContain('%PDF-');
  const saved = await save(page);
  expect(saved.bodies).toEqual(original.bodies);
  expect(saved.dimensions[0]).toEqual({ ...original.dimensions[0], labelRotation: 0 });
  expect(saved.settings.dimensionLineStyle).toBe('drafting');
  await page.getByRole('button', { name: 'Malli', exact: true }).click();
  await expect(page.getByText('Tallessa selaimessa', { exact: true })).toBeVisible();
  await page.reload();
  await expect(label).toHaveAttribute('transform', /rotate\(0\)/);
  await expect(group.locator('.dimension-extension')).toHaveAttribute('d', /M.+L/);
});

test('dimensions select in orange, edit text without moving geometry and support undo, multi-select and delete', async ({
  page,
}, info) => {
  const original = await setup(page);
  await labelClick(page, 'extent');
  const extent = page.locator('.model-dimensions [data-dimension="extent"]');
  await expect(extent).toHaveClass(/is-selected/);
  await expect(extent.locator('.dimension-line')).toHaveCSS('stroke', 'rgb(229, 120, 32)');
  await labelClick(page, 'points', true);
  const input = page.getByRole('textbox', { name: 'Merkinnän teksti', exact: true });
  await expect(input).toBeFocused();
  await input.fill('Aukko {mitta} mm');
  await input.press('Enter');
  await expect(page.locator('.model-dimensions [data-dimension="points"] text')).toHaveText(
    'Aukko 400 mm',
  );
  await page.screenshot({ path: info.outputPath('dimension-selected.png') });
  let saved = await save(page);
  expect(saved.bodies).toEqual(original.bodies);
  expect(saved.dimensions[1]).toEqual({ ...original.dimensions[1], label: 'Aukko {mitta} mm' });
  await headerAction(page, 'Peru');
  await expect(page.locator('.model-dimensions [data-dimension="points"] text')).toHaveText(
    '400 mm',
  );
  await headerAction(page, 'Palauta');
  await labelClick(page, 'points');
  await page.keyboard.down('Shift');
  await labelClick(page, 'extent');
  await page.keyboard.up('Shift');
  await expect(page.locator('.model-dimensions .is-selected')).toHaveCount(2);
  await page.getByRole('button', { name: 'Piilota valitut merkinnät', exact: true }).click();
  await expect(page.getByTestId('dimension-3d')).toHaveCount(0);
  await page.getByRole('button', { name: 'Näytä valitut merkinnät', exact: true }).click();
  await expect(page.locator('.model-dimensions .is-selected')).toHaveCount(2);
  await page.keyboard.press('Delete');
  await expect(page.getByTestId('dimension-3d')).toHaveCount(0);
  saved = await save(page);
  expect(saved.bodies).toEqual(original.bodies);
  expect(saved.guides).toEqual(original.guides);
  await headerAction(page, 'Peru');
  await expect(page.getByTestId('dimension-3d')).toHaveCount(2);
});

test('individual dimensions, guides and measurements hide and return through the list after reload', async ({
  page,
}) => {
  const original = await setup(page);
  await browserTab(page, 'Mitat');
  await page
    .getByTestId('dimension-row-extent')
    .getByRole('button', { name: 'Piilota dimensio', exact: true })
    .click();
  await expect(page.locator('.model-dimensions [data-dimension="extent"]')).toHaveCount(0);
  await browserTab(page, 'Viivat');
  for (const id of ['guide', 'free'])
    await page
      .getByTestId(`guide-row-${id}`)
      .getByRole('button', { name: 'Piilota viiva', exact: true })
      .click();
  await expect(page.getByTestId('guide-label')).toHaveCount(0);
  await page.getByRole('button', { name: 'Piilota kaikki mittaviivat', exact: true }).click();
  await page.getByRole('button', { name: 'Näytä kaikki mittaviivat', exact: true }).click();
  await expect(page.getByTestId('dimension-3d')).toHaveCount(1);
  await expect(page.getByTestId('guide-label')).toHaveCount(0);
  await expect(page.getByText('Tallessa selaimessa', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByTestId('dimension-3d')).toHaveCount(1);
  await browserTab(page, 'Mitat');
  await page
    .getByTestId('dimension-row-extent')
    .getByRole('button', { name: 'Näytä dimensio', exact: true })
    .click();
  await browserTab(page, 'Viivat');
  for (const id of ['guide', 'free'])
    await page
      .getByTestId(`guide-row-${id}`)
      .getByRole('button', { name: 'Näytä viiva', exact: true })
      .click();
  await expect(page.getByTestId('dimension-3d')).toHaveCount(2);
  await expect(page.getByTestId('guide-label')).toHaveCount(2);
  const saved = await save(page);
  expect(saved.bodies).toEqual(original.bodies);
  expect(saved.guides.every((g) => g.hidden === false)).toBe(true);
});

test('drawing text and visibility use the same annotation and persist back into the model', async ({
  page,
}) => {
  await setup(page);
  await page.getByRole('button', { name: 'Mittakuva', exact: true }).click();
  await expect(page.locator('.drawing-paper svg')).toBeVisible();
  const row = page.getByTestId('drawing-dimension-row-extent');
  await page.locator('.drawing-paper [data-dimension="extent"] text').dblclick();
  const input = page.getByRole('textbox', { name: 'Merkinnän teksti', exact: true });
  await expect(input).toBeFocused();
  await input.fill('Leveys {mitta}');
  await input.press('Enter');
  await expect(page.locator('.drawing-paper [data-dimension="extent"] text')).toHaveText(
    'Leveys 600',
  );
  await row.getByRole('button', { name: 'Piilota dimensio', exact: true }).click();
  await expect(page.locator('.drawing-paper [data-dimension="extent"]')).toHaveCount(0);
  await row.getByRole('button', { name: 'Näytä dimensio', exact: true }).click();
  await expect(page.locator('.drawing-paper [data-dimension="extent"]')).toHaveClass(/is-selected/);
  await page.getByRole('button', { name: 'Malli', exact: true }).click();
  await expect(page.locator('.model-dimensions [data-dimension="extent"] text')).toHaveText(
    'Leveys 600',
  );
  await page.getByRole('button', { name: 'Piilota kaikki mittaviivat', exact: true }).click();
  await page.getByRole('button', { name: 'Mittakuva', exact: true }).click();
  await expect(page.locator('.drawing-paper [data-dimension]')).toHaveCount(0);
  await page
    .getByRole('button', { name: 'Kaikki merkinnät on piilotettu · Näytä merkinnät', exact: true })
    .click();
  await expect(page.locator('.drawing-paper [data-dimension="extent"] text')).toHaveText(
    'Leveys 600',
  );
});

test('dimension lines can be picked away from the label, dragged and restored with their selection', async ({
  page,
}) => {
  const original = await setup(page);
  const line = page.locator('.model-dimensions [data-dimension="points"] .dimension-hit');
  const p = await line.evaluate((node) => {
    const path = node as SVGPathElement;
    const point = path.getPointAtLength(120).matrixTransform(path.getScreenCTM()!);
    return { x: point.x, y: point.y };
  });
  await page.mouse.click(p.x, p.y);
  await expect(page.locator('.model-dimensions [data-dimension="points"]')).toHaveClass(
    /is-selected/,
  );
  expect((await save(page)).dimensions).toEqual(original.dimensions);
  const label = page.locator('.model-dimensions [data-dimension="points"] .dimension-label');
  const b = (await label.boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2 + 30, { steps: 6 });
  await page.mouse.up();
  const changed = await save(page);
  expect(changed.bodies).toEqual(original.bodies);
  expect(changed.dimensions.find((d) => d.id === 'points')).not.toEqual(original.dimensions[1]);
  await expect(page.locator('.model-dimensions [data-dimension="points"]')).toHaveClass(
    /is-selected/,
  );
  await headerAction(page, 'Peru');
  expect((await save(page)).dimensions).toEqual(original.dimensions);
  await page.getByRole('button', { name: 'Palauta edellinen valinta', exact: true }).click();
  await expect(page.locator('.model-dimensions [data-dimension="points"]')).toHaveClass(
    /is-selected/,
  );
});

test('a selection rectangle includes dimensions and hidden guides stop snapping', async ({
  page,
}) => {
  const original = await setup(page);
  const extent = page.locator('.model-dimensions [data-dimension="extent"]');
  const b = (await extent.boundingBox())!;
  await page.mouse.move(b.x - 12, b.y - 12);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width + 12, b.y + b.height + 12, { steps: 8 });
  await page.mouse.up();
  await expect(extent).toHaveClass(/is-selected/);
  await expect(page.locator('.model-dimensions .is-selected')).toHaveCount(1);
  const p = await view(page, original.bodies);
  await browserTab(page, 'Viivat');
  await page
    .getByTestId('guide-row-free')
    .getByRole('button', { name: 'Piilota viiva', exact: true })
    .click();
  await page.getByRole('button', { name: 'Piilota mallilista', exact: true }).press('Enter');
  await page.keyboard.press('k');
  const target = p(150, 270, 20);
  await page.mouse.move(target.x, target.y);
  await expect(page.getByTestId('viewport')).not.toHaveAttribute('data-snap-key', /free/);
  await browserTab(page, 'Viivat');
  await page
    .getByTestId('guide-row-free')
    .getByRole('button', { name: 'Näytä viiva', exact: true })
    .click();
  await page.getByRole('button', { name: 'Piilota mallilista', exact: true }).press('Enter');
  await page.mouse.move(target.x + 1, target.y);
  await expect(page.getByTestId('viewport')).toHaveAttribute('data-snap-key', /free/);
});

test('section dimensions also select, edit and hide without modifying the cut or bodies', async ({
  page,
}) => {
  const original = await setup(page);
  const body = original.bodies[0];
  const { sectionFrame, sectionBodySignature } = await import('../src/model/sections');
  const signature = sectionBodySignature(body);
  const section = {
    id: 'section',
    name: 'A–A',
    flipped: false,
    frame: sectionFrame('z', [0, 0, 10]),
    dimensions: [
      {
        id: 'section-dim',
        start: { bodyId: body.id, point: [0, 0, 10], signature },
        end: { bodyId: body.id, point: [600, 0, 10], signature },
        axis: 'horizontal',
        offset: 60,
      },
    ],
  };
  await page.getByTestId('project-file').setInputFiles({
    name: 'section.nivo',
    mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify({ ...original, sections: [section] })),
  });
  await page.getByRole('button', { name: 'Mittakuva', exact: true }).click();
  await page.getByRole('button', { name: 'Leikkaus A–A', exact: true }).click();
  const dimension = page.locator('.drawing-paper [data-section-dimension="section-dim"]');
  await expect(dimension).toHaveAttribute('data-mm', '600');
  await dimension.locator('text').dblclick();
  await expect(dimension).toHaveClass(/is-selected/);
  const input = page.getByRole('textbox', { name: 'Merkinnän teksti', exact: true });
  await expect(input).toBeFocused();
  await input.fill('Leikkaus {mitta} mm');
  await input.press('Enter');
  await expect(dimension.locator('text')).toHaveText('Leikkaus 600 mm');
  const angle = page.getByRole('spinbutton', { name: 'Mittatekstin kierto' });
  await angle.fill('-30');
  await angle.press('Enter');
  await expect(dimension.locator('.dimension-label')).toHaveAttribute('transform', /rotate\(-30\)/);
  const row = page.getByTestId('section-dimension-row-section-dim');
  await row.getByRole('button', { name: 'Piilota dimensio', exact: true }).click();
  await expect(dimension).toHaveCount(0);
  await row.getByRole('button', { name: 'Näytä dimensio', exact: true }).click();
  await expect(dimension.locator('text')).toHaveText('Leikkaus 600 mm');
  const saved = await save(page);
  expect(saved.bodies).toEqual(original.bodies);
  expect(saved.sections?.[0].frame).toEqual(section.frame);
  expect(saved.sections?.[0].dimensions[0]).toMatchObject({
    ...section.dimensions[0],
    label: 'Leikkaus {mitta} mm',
    labelRotation: -30,
    hidden: false,
  });
});

test('measurement text accepts cancel and reset, and hiding retains an unfinished label in one undo step', async ({
  page,
}) => {
  const original = await setup(page);
  await browserTab(page, 'Viivat');
  const row = page.getByTestId('guide-row-free');
  await row.getByRole('button').first().click();
  const input = page.getByRole('textbox', { name: 'Merkinnän teksti', exact: true });
  await input.fill('Ei tallenneta');
  await input.press('Escape');
  await expect(input).toHaveValue('');
  await input.fill('Jako {mitta} mm');
  await page.getByRole('button', { name: 'Piilota merkintä', exact: true }).click();
  let saved = await save(page);
  expect(saved.guides[1]).toEqual({
    ...original.guides[1],
    label: 'Jako {mitta} mm',
    hidden: true,
  });
  await headerAction(page, 'Peru');
  expect((await save(page)).guides).toEqual(original.guides);
  await browserTab(page, 'Viivat');
  await row.getByRole('button').first().click();
  await input.fill('Uusi nimi');
  await input.press('Enter');
  await expect(page.getByTestId('guide-label').filter({ hasText: 'Uusi nimi' })).toHaveCount(1);
  await input.fill('');
  await input.press('Enter');
  await expect(page.getByTestId('guide-label').filter({ hasText: '200 mm' })).toHaveCount(1);
  saved = await save(page);
  expect(saved.guides).toEqual(original.guides);
  expect(saved.bodies).toEqual(original.bodies);
});

test('dimension and guide colour drags preview without project edits and commit one undo step', async ({
  page,
}) => {
  const original = await setup(page);
  for (const [tab, row, field, target, css] of [
    [
      'Mitat',
      'dimension-row-points',
      'Viivan väri',
      '[data-dimension="points"] .dimension-line',
      'stroke',
    ],
    [
      'Viivat',
      'guide-row-guide',
      'Numerolaatikon väri',
      '.guide-label[data-guide-id="guide"]',
      'background-color',
    ],
  ] as const) {
    await browserTab(page, tab);
    await page.getByTestId(row).getByRole('button').first().click();
    const picker = page.getByLabel(field, { exact: true });
    const drag = () =>
      picker.evaluate((node: HTMLInputElement) => {
        for (let i = 0; i < 100; i++) {
          node.value = '#' + (0x112200 + i).toString(16);
          node.dispatchEvent(new Event('input', { bubbles: true }));
        }
      });
    await drag();
    await expect(page.locator(target)).toHaveCSS(css, 'rgb(17, 34, 99)');
    const during = await save(page);
    expect(during.dimensions).toEqual(original.dimensions);
    expect(during.guides).toEqual(original.guides);
    await page.keyboard.press('Escape');
    await expect(page.locator(target)).not.toHaveCSS(css, 'rgb(17, 34, 99)');
    await drag();
    await picker.dispatchEvent('change');
    await expect(page.locator(target)).toHaveCSS(css, 'rgb(17, 34, 99)');
    const after = await save(page);
    if (tab === 'Mitat') expect(after.dimensions[1].lineColor).toBe('#112263');
    else expect(after.guides[0].labelColor).toBe('#112263');
    await headerAction(page, 'Peru');
    const restored = await save(page);
    expect(restored.dimensions).toEqual(original.dimensions);
    expect(restored.guides).toEqual(original.guides);
  }
});

test('model annotation appearance persists and is rendered in the A3 PNG', async ({
  page,
}, info) => {
  await setup(page);
  await browserTab(page, 'Mitat');
  await page.getByTestId('dimension-row-points').getByRole('button').first().click();
  const changeColor = async (name: string, value: string) => {
    await page.getByLabel(name, { exact: true }).fill(value);
  };
  await changeColor('Viivan väri', '#ff00bb');
  await changeColor('Numerolaatikon väri', '#19004a');
  await page.getByLabel('Numerolaatikon muoto').selectOption('square');
  await page.getByLabel('Viivatyyli', { exact: true }).selectOption('dotted');
  const group = page.locator('.point-dimensions [data-dimension="points"]');
  await expect(group.locator('rect')).toHaveAttribute('rx', '0');
  await expect(group.locator('.dimension-line')).toHaveCSS('stroke', 'rgb(255, 0, 187)');
  await expect(group.locator('.dimension-line')).toHaveCSS('stroke-dasharray', '1px, 4px');
  await expect(group.locator('text')).toHaveCSS('fill', 'rgb(255, 255, 255)');
  await browserTab(page, 'Viivat');
  await page.getByTestId('guide-row-guide').getByRole('button').first().click();
  await changeColor('Numerolaatikon väri', '#00ee77');
  await changeColor('Viivan väri', '#cc0066');
  await page.getByLabel('Numerolaatikon muoto').selectOption('pill');
  await page.getByLabel('Viivatyyli', { exact: true }).selectOption('dashed');
  const guide = page.locator('.guide-label[data-guide-id="guide"]');
  await expect(guide).toHaveCSS('background-color', 'rgb(0, 238, 119)');
  await expect(guide).toHaveCSS('color', 'rgb(0, 0, 0)');
  await page.getByRole('button', { name: 'Palauta oletusulkoasu' }).click();
  await expect(guide).not.toHaveCSS('background-color', 'rgb(0, 238, 119)');
  await headerAction(page, 'Peru');
  const project = await save(page);
  expect(project.guides[0]).toMatchObject({
    lineStyle: 'dashed',
    labelColor: '#00ee77',
    lineColor: '#cc0066',
    labelShape: 'pill',
  });
  await expect(page.getByText('Tallessa selaimessa', { exact: true })).toBeVisible();
  await page.reload();
  await expect(group.locator('rect')).toHaveCSS('fill', 'rgb(25, 0, 74)');
  await expect(guide).toHaveCSS('background-color', 'rgb(0, 238, 119)');
  await expect(guide).toHaveCSS('border-top-left-radius', '999px');
  await page.getByRole('button', { name: 'Kamera', exact: true }).click();
  await page.getByLabel('PNG-kuvan koko').selectOption('a3-landscape');
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Ota kuva', exact: true }).click();
  const image = await download;
  await image.saveAs(info.outputPath('styled-a3.png'));
  const png = await readFile((await image.path())!);
  const counts = await page.evaluate(async (base64) => {
    const image = new Image();
    image.src = 'data:image/png;base64,' + base64;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.width;
    canvas.height = image.height;
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(image, 0, 0);
    const { data } = ctx.getImageData(0, 0, canvas.width, canvas.height);
    let dark = 0,
      green = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (data[i] === 25 && data[i + 1] === 0 && data[i + 2] === 74) dark++;
      if (data[i] === 0 && data[i + 1] === 238 && data[i + 2] === 119) green++;
    }
    return [dark, green];
  }, png.toString('base64'));
  counts.forEach((count) => expect(count).toBeGreaterThan(100));
});
