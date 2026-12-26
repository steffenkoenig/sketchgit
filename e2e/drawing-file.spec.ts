/**
 * A drawing saved as a file and inserted again.
 */
import { readFile } from 'node:fs/promises';
import { test, expect, type Page } from '@playwright/test';
import { openApp } from './openApp';

type Json = Record<string, unknown>;

async function save(page: Page): Promise<string> {
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: /export/i }).first().click();
  await page.getByRole('menuitem', { name: 'Save as file' }).click();
  return readFile(await (await download).path(), 'utf8');
}

async function insert(page: Page, name: string, content: string): Promise<void> {
  const chooser = page.waitForEvent('filechooser');
  await page.locator('#tfile').press('Enter');
  await (await chooser).setFiles({ name, mimeType: 'application/json', buffer: Buffer.from(content) });
}

const objectsOf = (text: string) => (JSON.parse(text) as { objects: Json[] }).objects;

test('an inserted file adds to the drawing, keeps connections and is undone in one step', async ({ page }) => {
  await openApp(page);
  const box = (id: string, x: number) => ({
    type: 'rectangle', id, x, y: 0, width: 80, height: 60, strokeColor: '#e03131', strokeWidth: 2,
  });
  await insert(page, 'two.excalidraw', JSON.stringify({
    type: 'excalidraw', version: 2,
    elements: [box('a', 0), box('b', 240), { type: 'frame', id: 'f', x: 0, y: 0, width: 1, height: 1 }, {
      type: 'arrow', id: 'c', x: 80, y: 30, points: [[0, 0], [160, 0]], strokeColor: '#1971c2', strokeWidth: 2,
      startBinding: { elementId: 'a' }, endBinding: { elementId: 'b' },
    }],
  }));
  await expect(page.getByText('1 element was skipped')).toBeVisible();

  const first = await save(page);
  const [a, b, arrow] = objectsOf(first);
  expect([arrow._attachedFrom, arrow._attachedTo]).toEqual([a._id, b._id]);

  await insert(page, 'again.sketchgit.json', first);
  await expect(page.getByText('Inserted from the file')).toBeVisible();
  const both = objectsOf(await save(page));
  expect(both).toHaveLength(6);
  expect(new Set(both.map((o) => o._id)).size).toBe(6);
  expect([both[5]._attachedFrom, both[5]._attachedTo]).toEqual([both[3]._id, both[4]._id]);

  await page.keyboard.press('Control+z');
  await expect.poll(async () => objectsOf(await save(page)).length).toBe(3);

  await insert(page, 'broken.json', '{');
  await expect(page.getByText('damaged or not a drawing')).toBeVisible();
});

test('a file can be dropped on the canvas', async ({ page }) => {
  await openApp(page);
  await page.evaluate(() => {
    const content = { type: 'sketchgit-drawing', version: 1, objects: [{ type: 'Rect', width: 50, height: 50 }] };
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(new File([JSON.stringify(content)], 'one.sketchgit.json'));
    const options = { dataTransfer, bubbles: true, cancelable: true, clientX: 400, clientY: 300 };
    document.querySelector('#canvas-wrap canvas.upper-canvas')!.dispatchEvent(new DragEvent('drop', options));
  });
  await expect(page.getByText('Inserted from the file')).toBeVisible();
  expect(objectsOf(await save(page))).toHaveLength(1);
});
