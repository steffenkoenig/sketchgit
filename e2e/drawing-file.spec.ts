/**
 * A drawing saved as a file and inserted again.
 */
import { readFile } from 'node:fs/promises';
import { test, expect, type Page } from '@playwright/test';
import { Client } from 'pg';
import { openApp } from './openApp';

type Json = Record<string, unknown>;

async function save(page: Page, timeout?: number): Promise<string> {
  const download = page.waitForEvent('download', { timeout });
  // Without this a download that never comes is an unhandled error while the menu is being clicked.
  download.catch(() => {});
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

async function drop(page: Page, name: string, content: string): Promise<void> {
  await page.evaluate(([fileName, text]) => {
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(new File([text], fileName));
    const options = { dataTransfer, bubbles: true, cancelable: true, clientX: 400, clientY: 300 };
    document.querySelector('#canvas-wrap canvas.upper-canvas')!.dispatchEvent(new DragEvent('drop', options));
  }, [name, content]);
}

const box = (id: string, x: number) => ({
  type: 'rectangle', id, x, y: 0, width: 80, height: 60, strokeColor: '#e03131', strokeWidth: 2,
});
/** Two boxes and an arrow that holds on to both. */
const connected = [box('a', 0), box('b', 240), {
  type: 'arrow', id: 'c', x: 80, y: 30, points: [[0, 0], [160, 0]], strokeColor: '#1971c2', strokeWidth: 2,
  startBinding: { elementId: 'a' }, endBinding: { elementId: 'b' },
}];

test('an inserted file adds to the drawing, keeps connections and is undone in one step', async ({ page }) => {
  await openApp(page);
  await insert(page, 'two.excalidraw', JSON.stringify({
    type: 'excalidraw', version: 2, elements: [...connected, { type: 'frame', id: 'f', x: 0, y: 0, width: 1, height: 1 }],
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
  const content = { type: 'sketchgit-drawing', version: 1, objects: [{ type: 'Rect', width: 50, height: 50 }] };
  await drop(page, 'one.sketchgit.json', JSON.stringify(content));
  await expect(page.getByText('Inserted from the file')).toBeVisible();
  expect(objectsOf(await save(page))).toHaveLength(1);
});

test('an inserted file arrives at the others in the room, and one undo removes it for everyone', async ({ browser }) => {
  const room = `e2e-file-${Date.now()}`;
  const contexts = [await browser.newContext(), await browser.newContext()];
  const [first, second] = [await contexts[0].newPage(), await contexts[1].newPage()];
  try {
    for (const page of [first, second]) await openApp(page, `/?room=${room}`);
    // Live drawing reaches only those who have joined the room.
    for (const page of [first, second]) await expect(page.locator('#peerStatus')).toContainText('Connected to room');
    const content = JSON.stringify({ type: 'excalidraw', version: 2, elements: connected });
    // An empty drawing cannot be saved, so one shape is there from the start.
    await insert(first, 'one.excalidraw', JSON.stringify({ type: 'excalidraw', version: 2, elements: [box('s', 600)] }));
    // An empty drawing gives no file: not there yet counts as none, instead of waiting for a download for ever.
    const countAt = async (page: Page) => save(page, 1_000).then((text) => objectsOf(text).length, () => 0);
    await expect.poll(() => countAt(second)).toBe(1);
    const isConnected = async () => {
      const [, a, b, arrow] = objectsOf(await save(second));
      return !!arrow && arrow._attachedFrom === a._id && arrow._attachedTo === b._id;
    };

    for (const way of [() => insert(first, 'two.excalidraw', content), () => drop(first, 'two.excalidraw', content)]) {
      await way();
      await expect.poll(isConnected).toBe(true);
      await first.keyboard.press('Control+z');
      await expect.poll(() => countAt(first)).toBe(1);
      await expect.poll(() => countAt(second)).toBe(1);
    }
  } finally {
    for (const context of contexts) await context.close();
  }
});

/** Create an account, sign the page in with it and return the id of the user. */
async function signUp(page: Page, name: string): Promise<string> {
  const email = `${name}-${Date.now()}@example.com`;
  const password = 'E2ePassword123!';
  expect((await page.request.post('/api/auth/register', { data: { email, password, name } })).status()).toBe(201);
  await page.goto('/auth/signin');
  await page.getByLabel(/email/i).fill(email);
  await page.getByLabel(/password/i).fill(password);
  await page.getByRole('button', { name: /^sign in$/i }).click();
  await page.waitForURL((url) => !url.pathname.startsWith('/auth'));
  const session = (await (await page.request.get('/api/auth/session')).json()) as { user: { id: string } };
  return session.user.id;
}

/** Written straight to the database, which is the shortest way to a view-only member. */
async function makeViewer(room: string, userId: string): Promise<void> {
  const database = new Client({ connectionString: process.env.DATABASE_URL });
  await database.connect();
  try {
    await database.query(
      'INSERT INTO "RoomMembership" ("roomId", "userId", role) VALUES ($1, $2, \'VIEWER\')', [room, userId]);
  } finally {
    await database.end();
  }
}

test('a view-only member can insert neither by button nor by drop, and the server refuses it', async ({ browser }) => {
  test.setTimeout(90_000);
  const room = `e2e-viewer-${Date.now()}`;
  const contexts = [await browser.newContext(), await browser.newContext()];
  const [owner, viewer] = [await contexts[0].newPage(), await contexts[1].newPage()];
  try {
    const viewerId = await signUp(viewer, 'viewer');
    // The comments are loaded once the room is joined, and so stored.
    const joined = owner.waitForResponse((r) => r.url().endsWith(`/api/rooms/${room}/comments`) && r.ok());
    await openApp(owner, `/?room=${room}`);
    await joined;
    await makeViewer(room, viewerId);

    await openApp(viewer, `/?room=${room}`);
    await expect(viewer.locator('body')).toHaveClass(/role-viewer/);
    await insert(owner, 'one.excalidraw', JSON.stringify({ type: 'excalidraw', version: 2, elements: [box('s', 0)] }));
    // The toolbar is out of reach for the mouse; the keyboard must not open a file either.
    let hasChooser = false;
    viewer.on('filechooser', () => { hasChooser = true; });
    for (const button of ['#tfile', '#timage']) await viewer.locator(button).press('Enter');
    await drop(viewer, 'two.excalidraw', JSON.stringify({ type: 'excalidraw', version: 2, elements: connected }));
    await viewer.waitForTimeout(1_000);
    expect(hasChooser).toBe(false);
    const before = await save(viewer);
    expect(objectsOf(before)).toHaveLength(1);
    expect(objectsOf(await save(owner))).toHaveLength(1);

    const sent = await viewer.request.post(`/api/rooms/${room}/draw`, {
      data: { type: 'draw', clientId: 'viewer', canvas: before },
    });
    expect(sent.status()).toBe(403);
  } finally {
    for (const context of contexts) await context.close();
  }
});
