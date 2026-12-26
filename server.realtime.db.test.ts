/**
 * Starts the real server (server.ts with Next.js in dev mode) and talks to it
 * over HTTP and WebSocket. Runs in CI; locally set TEST_DATABASE_URL to a
 * migrated database.
 */
import { randomUUID } from "node:crypto";
import { spawn, type ChildProcess } from "node:child_process";
import { createServer, connect, type AddressInfo } from "node:net";
import { WebSocket } from "ws";
import { encode } from "@auth/core/jwt";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addShareLink, SHARE_COOKIE_NAME } from "@/lib/server/shareLinkTokens";

const url = process.env.TEST_DATABASE_URL;
if (url) process.env.DATABASE_URL = url;

const START_TIMEOUT_MS = 90_000;
type Message = { type: string; [key: string]: unknown };

function freePort(): Promise<number> {
  return new Promise((resolve) => {
    const probe = createServer().listen(0, "127.0.0.1", () => {
      const { port } = probe.address() as AddressInfo;
      probe.close(() => resolve(port));
    });
  });
}

/** A WebSocket client that keeps every message it received. */
class Peer {
  readonly messages: Message[] = [];
  readonly socket: WebSocket;
  closeCode: number | null = null;

  constructor(address: string, headers: Record<string, string> = {}) {
    this.socket = new WebSocket(address, { headers });
    this.socket.on("message", (data) => this.messages.push(JSON.parse(String(data)) as Message));
    this.socket.on("close", (code) => { this.closeCode = code; });
    this.socket.on("error", () => { this.closeCode ??= 0; });
  }

  async next(type: string): Promise<Message> {
    return waitFor(() => this.messages.find((message) => message.type === type), `message ${type}`);
  }

  has(type: string): boolean {
    return this.messages.some((message) => message.type === type);
  }
}

async function waitFor<T>(read: () => T | undefined | null | false, what: string, timeoutMs = 20_000): Promise<T> {
  const end = Date.now() + timeoutMs;
  while (Date.now() < end) {
    const value = read();
    if (value) return value;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  throw new Error(`Timed out waiting for ${what}`);
}

const FIRST = `a${Date.now().toString(16)}`;
const SECOND = `b${Date.now().toString(16)}`;
const quiet = () => new Promise((resolve) => setTimeout(resolve, 400));

// The dev server compiles a route on its first request, which can take seconds.
describe.skipIf(!url)("realtime server", { timeout: 60_000 }, async () => {
  const { prisma } = await import("@/lib/db/prisma");
  const id = `realtime-${Date.now()}`;
  const secret = "realtime-test-secret-1234567890-abcdefgh";
  let server: ChildProcess;
  let origin: string;
  let log = "";
  const peers: Peer[] = [];

  const join = (room: string, headers?: Record<string, string>) => {
    const peer = new Peer(`${origin.replace("http", "ws")}/ws?room=${room}&name=Test`, headers);
    peers.push(peer);
    return peer;
  };
  const share = async (room: string, link: { scope: "ROOM" | "BRANCH" | "COMMIT"; branches?: string[]; commitSha?: string }) => {
    const data = { token: randomUUID(), roomId: room, permission: "VIEW" as const, ...link };
    const { id: linkId } = await prisma.shareLink.create({ data });
    return { linkId, headers: { cookie: `${SHARE_COOKIE_NAME}=${addShareLink(undefined, linkId)}` } };
  };
  const sessionCookie = async (name: string, userId: string) => ({
    cookie: `${name}=${await encode({ token: { sub: userId, id: userId }, secret, salt: name })}`,
  });
  const commit = (room: string, sha: string, branch: string, clientId: string) =>
    fetch(`${origin}/api/rooms/${room}/commits`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        type: "commit", clientId, sha,
        commit: { branch, message: sha, canvas: '{"objects":[]}', parent: null, parents: [], isMerge: false },
      }),
    });

  beforeAll(async () => {
    process.env.SHARE_LINK_SECRET = secret;
    const port = await freePort();
    origin = `http://localhost:${port}`;
    server = spawn(process.execPath, ["node_modules/.bin/tsx", "server.ts"], {
      env: {
        ...process.env,
        NODE_ENV: "development", PORT: String(port),
        AUTH_SECRET: secret, SHARE_LINK_SECRET: secret, NEXTAUTH_URL: origin, REDIS_URL: undefined,
        TRUST_PROXY: undefined, DISABLE_RATE_LIMIT: undefined, RATE_LIMIT_MAX: "10", RATE_LIMIT_WINDOW: "60",
      },
    });
    server.stdout?.on("data", (data) => { log += String(data); });
    server.stderr?.on("data", (data) => { log += String(data); });
    await waitFor(() => log.includes("SketchGit server listening") || server.exitCode !== null, "the server", START_TIMEOUT_MS);
    expect(server.exitCode, log).toBeNull();
    // Plain HTTP first: Next.js installs its own upgrade handling on the first request.
    const plain = await fetch(`${origin}/ws`);
    expect(plain.status, log.slice(-2000)).toBe(503);

    await prisma.user.create({ data: { id: `${id}-user`, email: `${id}@example.com` } });
    await prisma.room.create({
      data: {
        id: `${id}-private`, isPublic: false, ownerId: `${id}-user`,
        memberships: { create: { userId: `${id}-user`, role: "OWNER" } },
        commits: {
          create: ["main", "other"].map((branch) => ({
            sha: `${id}-${branch}`, branch, message: branch, canvasJson: { objects: [] }, parents: [],
          })),
        },
      },
    });
    await prisma.branch.createMany({
      data: ["main", "other"].map((name) => ({ roomId: `${id}-private`, name, headSha: `${id}-${name}` })),
    });
  }, START_TIMEOUT_MS + 60_000);

  afterAll(async () => {
    for (const peer of peers) peer.socket.terminate();
    if (server?.exitCode === null) {
      const exited = new Promise((resolve) => server.once("exit", resolve));
      server.kill("SIGTERM");
      const force = setTimeout(() => server.kill("SIGKILL"), 8_000);
      await exited;
      clearTimeout(force);
    }
    await prisma.room.deleteMany({ where: { id: { startsWith: id } } });
    await prisma.user.deleteMany({ where: { id: { startsWith: id } } });
    await prisma.$disconnect();
  }, 30_000);

  it("sends pages with a content security policy that their scripts satisfy", async () => {
    for (const path of ["/", "/auth/signin"]) {
      const response = await fetch(origin + path);
      const nonce = /'nonce-([^']+)'/.exec(response.headers.get("content-security-policy") ?? "")?.[1];
      expect(nonce, path).toBeTruthy();
      const inlineScripts = (await response.text()).match(/<script(?![^>]*\ssrc=)[^>]*>/g) ?? [];
      expect(inlineScripts.length).toBeGreaterThan(0);
      for (const script of inlineScripts) expect(script).toContain(`nonce="${nonce}"`);
    }
  });

  it("counts requests by connection, whatever address the client claims", async () => {
    const statuses: number[] = [];
    for (let i = 0; i < 11; i++) {
      const claimed = `client-${i}`;
      const response = await fetch(`${origin}/api/auth/forgot-password`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": claimed, "x-sketchgit-client-ip": claimed },
        body: "{}",
      });
      statuses.push(response.status);
    }
    expect(statuses.slice(0, 10)).not.toContain(429);
    expect(statuses[10]).toBe(429);
  });

  it("accepts connections after HTTP requests and keeps them open", async () => {
    const peer = join(`${id}-public`);
    const welcome = await peer.next("welcome");
    expect(welcome).toMatchObject({ roomId: `${id}-public`, role: "EDITOR" });
    await quiet();
    expect(peer.closeCode).toBeNull();
  });

  it("leaves the hot-reload socket of the dev server to Next.js", async () => {
    const peer = new Peer(`${origin.replace("http", "ws")}/_next/hmr?id=test`, { origin });
    peers.push(peer);
    await waitFor(() => peer.socket.readyState === WebSocket.OPEN, "the hot-reload socket");
    await quiet();
    expect(peer.closeCode).toBeNull();
  });

  it("refuses other origins and other paths", async () => {
    const foreign = join(`${id}-public`, { origin: "https://example.com" });
    const elsewhere = new Peer(`${origin.replace("http", "ws")}/elsewhere`);
    await waitFor(() => foreign.closeCode !== null && elsewhere.closeCode !== null, "the refusals");
    expect(foreign.messages).toEqual([]);
  });

  it("delivers a commit made over HTTP to the others in the room and to those who join later", async () => {
    const room = `${id}-commits`;
    const [author, reader] = [join(room), join(room)];
    const { clientId } = await author.next("welcome");
    await reader.next("welcome");

    expect((await commit(room, FIRST, "main", String(clientId))).status).toBe(201);
    expect(await reader.next("commit")).toMatchObject({ sha: FIRST });
    expect(author.has("commit")).toBe(false);

    // The first late reader fills the server's snapshot cache, the second must not get a stale one.
    expect(Object.keys((await join(room).next("fullsync")).commits as object)).toEqual([FIRST]);
    expect((await commit(room, SECOND, "main", String(clientId))).status).toBe(201);
    expect(Object.keys((await join(room).next("fullsync")).commits as object)).toContain(SECOND);
  });

  it("survives a client that breaks the protocol or disconnects abruptly", async () => {
    const peer = join(`${id}-public`);
    await peer.next("welcome");
    const raw = (peer.socket as unknown as { _socket: { write(data: Buffer): void } })._socket;
    raw.write(Buffer.from([0xff, 0xff, 0xff, 0xff]));
    await waitFor(() => peer.closeCode !== null, "the close");

    const { port, hostname } = new URL(origin);
    for (let i = 0; i < 5; i++) {
      const socket = connect(Number(port), hostname);
      socket.on("error", () => {});
      await new Promise((resolve) => socket.once("connect", resolve));
      socket.write(`GET /ws?room=${id}-public HTTP/1.1\r\nHost: x\r\nUpgrade: websocket\r\nConnection: Upgrade\r\n` +
        "Sec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\nSec-WebSocket-Version: 13\r\n\r\n");
      socket.resetAndDestroy();
    }
    await quiet();
    expect(server.exitCode).toBeNull();
    await join(`${id}-public`).next("welcome");
  });

  describe("private room", () => {
    const room = `${id}-private`;

    it("turns away visitors without access", async () => {
      const peer = join(room);
      expect(await peer.next("error")).toMatchObject({ code: "ACCESS_DENIED" });
      await waitFor(() => peer.closeCode === 1008, "the close");
      expect(peer.has("fullsync")).toBe(false);
    });

    it.each(["authjs.session-token", "__Secure-authjs.session-token"])("knows the member from the %s cookie", async (name) => {
      const peer = join(room, await sessionCookie(name, `${id}-user`));
      expect(await peer.next("welcome")).toMatchObject({ role: "OWNER" });
    });

    it("limits a branch link to that branch", async () => {
      const guest = join(room, (await share(room, { scope: "BRANCH", branches: ["main"] })).headers);
      const { commits, branches } = await guest.next("fullsync");
      expect(Object.keys(commits as object)).toEqual([`${id}-main`]);
      expect(Object.keys(branches as object)).toEqual(["main"]);
    });

    it("does not pass the state of others to a commit link, nor its messages to others", async () => {
      const owner = join(room, await sessionCookie("authjs.session-token", `${id}-user`));
      await owner.next("welcome");
      const guest = join(room, (await share(room, { scope: "COMMIT", commitSha: `${id}-main` })).headers);
      const { clientId } = await guest.next("welcome");
      expect(Object.keys((await guest.next("fullsync")).commits as object)).toEqual([`${id}-main`]);

      guest.socket.send(JSON.stringify({ type: "fullsync-request" }));
      const state = { commits: {}, branches: {}, HEAD: "main", detached: null };
      owner.socket.send(JSON.stringify({ type: "fullsync", targetId: clientId, ...state }));
      await quiet();
      expect(owner.has("fullsync-request")).toBe(false);
      expect(guest.messages.filter((message) => message.type === "fullsync")).toHaveLength(1);
    });

    it("lets only editors hand their state to one other client", async () => {
      const cookie = await sessionCookie("authjs.session-token", `${id}-user`);
      const [owner, second, third] = [join(room, cookie), join(room, cookie), join(room, cookie)];
      const targetId = (await second.next("welcome")).clientId;
      await third.next("welcome");
      const viewer = join(room, (await share(room, { scope: "ROOM" })).headers);
      expect(await viewer.next("welcome")).toMatchObject({ role: "VIEWER" });
      const marked = (HEAD: string) => JSON.stringify({ type: "fullsync", targetId, commits: {}, branches: {}, HEAD, detached: null });

      viewer.socket.send(marked("from-viewer"));
      await owner.next("welcome");
      owner.socket.send(marked("from-owner"));
      await waitFor(() => second.messages.some((message) => message.HEAD === "from-owner"), "the state");
      expect(second.messages.some((message) => message.HEAD === "from-viewer")).toBe(false);
      expect(third.messages.some((message) => message.HEAD === "from-owner")).toBe(false);
    });

    it("sends guests away when their link is revoked, and nobody else", async () => {
      const cookie = await sessionCookie("authjs.session-token", `${id}-user`);
      const [first, second] = [await share(room, { scope: "ROOM" }), await share(room, { scope: "BRANCH", branches: ["main"] })];
      const [owner, guest, other] = [join(room, cookie), join(room, first.headers), join(room, second.headers)];
      await Promise.all([owner, guest, other].map((peer) => peer.next("welcome")));

      const revoked = await fetch(`${origin}/api/rooms/${room}/share-links/${first.linkId}`, { method: "DELETE", headers: cookie });
      expect(revoked.status).toBe(200);
      expect(await guest.next("error")).toMatchObject({ code: "ACCESS_DENIED", reason: "PRIVATE_ROOM" });
      await waitFor(() => guest.closeCode === 1008, "the close");
      expect([owner.closeCode, other.closeCode]).toEqual([null, null]);
      expect([owner, other].some((peer) => peer.has("access-changed"))).toBe(false);
    });

    it("sends everyone without access away when the owner makes the room private", async () => {
      const cookie = await sessionCookie("authjs.session-token", `${id}-user`);
      const change = (isPublic: boolean) => fetch(`${origin}/api/rooms/${room}`, {
        method: "PATCH", headers: { ...cookie, "content-type": "application/json" }, body: JSON.stringify({ isPublic }),
      });
      expect((await change(true)).status).toBe(200);
      const viewer = await share(room, { scope: "ROOM" });
      const [owner, visitor, guest] = [join(room, cookie), join(room), join(room, viewer.headers)];
      await Promise.all([owner, visitor, guest].map((peer) => peer.next("welcome")));

      expect((await change(false)).status).toBe(200);
      expect(await visitor.next("error")).toMatchObject({ code: "ACCESS_DENIED", reason: "PRIVATE_ROOM" });
      await waitFor(() => visitor.closeCode === 1008, "the close");
      // The guest connects again and may only view from now on.
      await waitFor(() => guest.closeCode === 1012, "the close");
      expect(await join(room, viewer.headers).next("welcome")).toMatchObject({ role: "VIEWER" });
      expect(owner.closeCode).toBeNull();
    });
  });
});
