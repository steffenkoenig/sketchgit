/**
 * Every route of a private room, asked by everybody who might ask, against a real PostgreSQL.
 * Locally set TEST_DATABASE_URL to a migrated database.
 */
import { randomUUID } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

const url = process.env.TEST_DATABASE_URL;
if (url) process.env.DATABASE_URL = url;

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));

const WHO = ["owner", "editor", "committer", "viewer", "signedInGuest", "guest", "branchGuest", "commitGuest", "stranger", "nobody"] as const;
type Who = (typeof WHO)[number];

interface Row {
  route: string;
  method: "GET" | "POST" | "PATCH" | "DELETE";
  what?: string;
  query?: string;
  params?: Record<string, string>;
  body?: () => object;
  /** The answers, in the order of WHO. */
  answers: string;
}

const id = randomUUID().slice(0, 8);
const roomId = `private-${id}`;
const roomName = `secret-name-${id}`;
const newSha = () => randomUUID().replaceAll("-", "");
const [BASE, MAIN, FEATURE] = [newSha(), newSha(), newSha()];
const clientId = "client";
const newCommit = (branch: string, parent: string) => () => ({
  type: "commit", clientId, sha: newSha(),
  commit: { branch, parent, parents: [parent], message: "new", canvas: '{"objects":[]}', ts: 1, isMerge: false },
});

//           owner edit comm view | guest: signed-in, room, branch, commit | stranger nobody
const READ_PART = "200 200 200 200  200 200 200 200  403 401";
const READ_ROOM = "200 200 200 200  200 200 403 403  403 401";
const JOIN =      "204 204 204 204  204 204 204 403  403 401";
const WRITE =     "204 204 204 403  403 403 204 403  403 401";
const OWN = (ok: number) => `${ok} 403 403 403  403 401 401 401  403 401`;

const ROWS: Row[] = [
  { route: "commits", method: "GET", answers: READ_PART },
  { route: "commits", method: "GET", what: "with drawings", query: "?canvas=true", answers: READ_PART },
  { route: "commits", method: "POST", what: "to main", body: newCommit("main", MAIN), answers: "201 201 201 403  403 403 403 403  403 401" },
  { route: "commits", method: "POST", what: "to the shared branch", body: newCommit("feature", FEATURE), answers: "201 201 201 403  403 403 201 403  403 401" },
  { route: "commits", method: "POST", what: "from a hidden commit", body: newCommit("feature", MAIN), answers: "201 201 201 403  403 403 403 403  403 401" },
  { route: "export", method: "GET", query: "?format=svg", answers: READ_PART },
  { route: "export", method: "GET", what: "of the shared commit", query: `?format=svg&sha=${FEATURE}`, answers: READ_PART },
  { route: "export", method: "GET", what: "of another commit", query: `?format=svg&sha=${MAIN}`, answers: "200 200 200 200  200 200 404 404  403 401" },
  // Draws what the request contains and reads nothing from the room.
  { route: "export", method: "POST", body: () => ({ format: "svg", canvasJson: { objects: [] } }), answers: "200 200 200 200  200 200 200 200  200 200" },
  { route: "events", method: "GET", answers: "200 200 200 200  200 401 401 401  403 401" },
  { route: "comments", method: "GET", answers: READ_ROOM },
  { route: "comments", method: "POST", body: () => ({ x: 0, y: 0, text: "Hi" }), answers: "201 201 201 403  403 403 403 403  403 401" },
  { route: "comments/[commentId]", method: "PATCH", params: { commentId: "none" }, body: () => ({ isResolved: true }), answers: "404 404 404 403  403 403 403 403  403 401" },
  { route: "comments/[commentId]", method: "DELETE", params: { commentId: "none" }, answers: "404 404 404 403  403 403 403 403  403 401" },
  { route: "draw", method: "POST", body: () => ({ type: "draw", clientId, canvas: "{}" }), answers: WRITE },
  { route: "object-lock", method: "POST", body: () => ({ type: "object-lock", clientId, objectIds: ["a"] }), answers: WRITE },
  { route: "object-unlock", method: "POST", body: () => ({ type: "object-unlock", clientId }), answers: WRITE },
  { route: "cursor", method: "POST", body: () => ({ type: "cursor", clientId, x: 1, y: 1 }), answers: JOIN },
  { route: "follow", method: "POST", body: () => ({ clientId, action: "request" }), answers: JOIN },
  { route: "profile", method: "POST", body: () => ({ type: "profile", clientId, name: "Me" }), answers: JOIN },
  { route: "profile", method: "POST", what: "on another branch", body: () => ({ type: "profile", clientId, branch: "main" }), answers: "204 204 204 204  204 204 403 403  403 401" },
  { route: "view-sync", method: "POST", body: () => ({ type: "view-sync", clientId, vpt: [1, 0, 0, 1, 0, 0], branch: "feature" }), answers: JOIN },
  { route: "view-sync", method: "POST", what: "on another branch", body: () => ({ type: "view-sync", clientId, vpt: [1, 0, 0, 1, 0, 0], branch: "main" }), answers: "204 204 204 204  204 204 403 403  403 401" },
  { route: "branch", method: "POST", what: "switch", body: () => ({ type: "branch-update", clientId, branch: "feature", headSha: FEATURE }), answers: WRITE },
  { route: "branch", method: "POST", what: "move to a hidden commit", body: () => ({ type: "branch-update", clientId, branch: "feature", headSha: MAIN }), answers: "204 204 204 403  403 403 403 403  403 401" },
  { route: "branch", method: "POST", what: "delete", body: () => ({ type: "branch-update", clientId, branch: "none", headSha: FEATURE, isDeleted: true }), answers: "422 422 422 403  403 403 403 403  403 401" },
  { route: "subscribe", method: "POST", body: () => ({ frequency: "DAILY" }), answers: "200 200 200 200  403 401 401 401  403 401" },
  // Only about the subscription of whoever asks.
  { route: "subscribe", method: "GET", answers: "200 200 200 200  200 401 401 401  200 401" },
  { route: "subscribe", method: "DELETE", answers: "200 200 200 200  200 401 401 401  200 401" },
  // Says whether there is a password, which the password dialog has to know.
  { route: "unlock", method: "GET", answers: "200 200 200 200  200 200 200 200  200 200" },
  { route: "unlock", method: "POST", body: () => ({ password: "wrong" }), answers: "400 400 400 400  400 400 400 400  400 400" },
  { route: "members", method: "GET", answers: OWN(200) },
  { route: "members/[userId]", method: "PATCH", params: { userId: "none" }, body: () => ({ role: "OWNER" }), answers: OWN(404) },
  { route: "invitations", method: "POST", body: () => ({}), answers: OWN(201) },
  { route: "invitations", method: "DELETE", answers: OWN(200) },
  { route: "share-links", method: "GET", answers: OWN(200) },
  { route: "share-links", method: "POST", body: () => ({}), answers: OWN(201) },
  // The links end with this, so the last test asks for DELETE /share-links.
  { route: "share-links/[linkId]", method: "DELETE", params: { linkId: "none" }, answers: OWN(404) },
  { route: "", method: "GET", answers: READ_PART },
  { route: "", method: "PATCH", what: "who can open it", body: () => ({ isPublic: false }), answers: OWN(200) },
  { route: "", method: "PATCH", what: "its address", body: () => ({ slug: null }), answers: OWN(200) },
  { route: "", method: "PATCH", what: "its name", body: () => ({ name: roomName }), answers: OWN(200) },
];

/** These take people or the room away, so they are asked at the end, and whoever may do it comes last. */
const LAST_ROWS: Row[] = [
  { route: "members/me", method: "DELETE", answers: "409 204 204 204  404 401 401 401  404 401" },
  { route: "", method: "DELETE", answers: OWN(204) },
];

const folder = join(process.cwd(), "app/api/rooms/[roomId]");

describe.skipIf(!url)("access to a private room (database)", async () => {
  const { prisma } = await import("@/lib/db/prisma");
  const { auth } = await import("@/lib/auth");
  const { addShareLink, SHARE_COOKIE_NAME } = await import("@/lib/server/shareLinkTokens");
  const { grantRoomUnlock, ROOM_UNLOCK_COOKIE_NAME } = await import("@/lib/server/roomPasswordCookie");
  const users: Partial<Record<Who, string>> = {};
  const links: Partial<Record<Who, string>> = {};

  const ask = async (who: Who, { route, method, query = "", params = {}, body }: Omit<Row, "answers">, extraCookie = "") => {
    const userId = users[who];
    vi.mocked(auth as () => Promise<unknown>).mockResolvedValue(
      userId ? { user: { id: userId, email: `${userId}@example.com` } } : null,
    );
    const link = links[who];
    const cookie = [link ? `${SHARE_COOKIE_NAME}=${addShareLink(undefined, link)}` : "", extraCookie].filter(Boolean).join("; ");
    const handlers = (await import(join(folder, route, "route.ts"))) as Record<string, (req: NextRequest, context: object) => Promise<Response>>;
    const req = new NextRequest(`http://localhost/api/rooms/${roomId}/${route}${query}`, {
      method, headers: { cookie }, ...(body ? { body: JSON.stringify(body()) } : {}),
    });
    return handlers[method](req, { params: Promise.resolve({ roomId, ...params }) });
  };
  const shasFor = async (who: Who, query: string) => {
    const { commits, branches } = (await (await ask(who, { route: "commits", method: "GET", query })).json()) as {
      commits: { sha: string }[]; branches: object;
    };
    const original = commits.map(({ sha }) => sha).filter((sha) => [BASE, MAIN, FEATURE].includes(sha));
    return { shas: original.sort(), branches: Object.keys(branches).sort() };
  };

  const share = async (data: object) =>
    (await prisma.shareLink.create({ data: { token: randomUUID(), roomId, permission: "VIEW", ...data } })).id;

  beforeAll(async () => {
    vi.stubEnv("AUTH_SECRET", "test-secret");
    for (const who of ["owner", "editor", "committer", "viewer", "signedInGuest", "stranger"] as const) {
      users[who] = (await prisma.user.create({ data: { email: `${who}-${id}@example.com` } })).id;
    }
    const roles = { editor: "EDITOR", committer: "COMMITTER", viewer: "VIEWER" } as const;
    await prisma.room.create({
      data: {
        id: roomId, slug: `slug-${id}`, name: roomName, ownerId: users.owner, isPublic: false,
        memberships: { create: Object.entries(roles).map(([who, role]) => ({ userId: users[who as Who]!, role })) },
        branches: { create: [{ name: "main", headSha: MAIN }, { name: "feature", headSha: FEATURE }] },
        state: { create: { headBranch: "main", headSha: MAIN } },
      },
    });
    const commits = [[BASE, null, "main"], [MAIN, BASE, "main"], [FEATURE, BASE, "feature"]] as const;
    for (const [sha, parentSha, branch] of commits) {
      await prisma.commit.create({
        data: { sha, roomId, parentSha, parents: parentSha ? [parentSha] : [], branch, message: sha, canvasJson: { objects: [] } },
      });
    }
    links.guest = await share({ scope: "ROOM" });
    links.signedInGuest = links.guest;
    links.branchGuest = await share({ scope: "BRANCH", branches: ["feature"], permission: "ADMIN" });
    links.commitGuest = await share({ scope: "COMMIT", commitSha: FEATURE });
  });
  afterAll(async () => {
    vi.unstubAllEnvs();
    await prisma.room.deleteMany({ where: { id: roomId } });
    await prisma.deletedRoom.deleteMany({ where: { id: { in: [roomId, `slug-${id}`] } } });
    await prisma.user.deleteMany({ where: { id: { in: Object.values(users) } } });
    await prisma.$disconnect();
  });

  it("covers every route", () => {
    const files = readdirSync(folder, { recursive: true, encoding: "utf8" }).filter((file) => file.endsWith("route.ts"));
    const routes = files.flatMap((file) =>
      [...readFileSync(join(folder, file), "utf8").matchAll(/^export async function (GET|POST|PUT|PATCH|DELETE)/gm)]
        .map(([, method]) => `${method} ${file.replace(/\/?route\.ts$/, "")}`));
    const asked = [...[...ROWS, ...LAST_ROWS].map(({ route, method }) => `${method} ${route}`), "DELETE share-links"];
    expect([...new Set(asked)].sort()).toEqual(routes.sort());
  });

  it("shows guests of a branch or commit only that part", async () => {
    for (const query of ["", "?canvas=true"]) {
      expect(await shasFor("viewer", query)).toEqual({ shas: [BASE, FEATURE, MAIN].sort(), branches: ["feature", "main"] });
      expect(await shasFor("branchGuest", query)).toEqual({ shas: [BASE, FEATURE].sort(), branches: ["feature"] });
      expect(await shasFor("commitGuest", query)).toEqual({ shas: [FEATURE], branches: [] });
    }
  });

  it.each(ROWS.map((row) => [`${row.method} /${row.route} ${row.what ?? ""}`.trim(), row] as const))("%s", async (_, row) => {
    const answers: string[] = [];
    for (const who of WHO) {
      const res = await ask(who, row);
      answers.push(String(res.status));
      if (who === "stranger" || who === "nobody") expect(await res.text()).not.toMatch(new RegExp(`slug-|secret-name|${MAIN}|${FEATURE}`));
    }
    expect(answers).toEqual(row.answers.split(/\s+/));
  });

  it("opens and closes the room for strangers, and leaves members and guests what they have", async () => {
    const read = async (who: Who) => (await ask(who, { route: "commits", method: "GET" })).status;
    const change = (isPublic: boolean) => ask("owner", { route: "", method: "PATCH", body: () => ({ isPublic }) });
    expect(await (await change(true)).json()).toEqual({ id: roomId, isPublic: true });
    expect([await read("stranger"), await read("nobody")]).toEqual([200, 200]);
    await change(false);
    expect([await read("stranger"), await read("nobody"), await read("viewer"), await read("guest")]).toEqual([403, 401, 200, 200]);
  });

  it("records what was changed, and tells changes of roles to owners only", async () => {
    await ask("owner", { route: "", method: "PATCH", body: () => ({ isPublic: true }) });
    await ask("owner", { route: "", method: "PATCH", body: () => ({ isPublic: false }) });
    await ask("owner", { route: "", method: "PATCH", body: () => ({ isPublic: false }) });
    const member = users.committer!;
    await ask("owner", { route: "members/[userId]", method: "PATCH", params: { userId: member }, body: () => ({ role: "COMMITTER" }) });
    await ask("owner", { route: "members/[userId]", method: "PATCH", params: { userId: member }, body: () => ({ role: "EDITOR" }) });
    await ask("owner", { route: "members/[userId]", method: "PATCH", params: { userId: member }, body: () => ({ role: "COMMITTER" }) });
    await prisma.branch.create({ data: { roomId, name: "old", headSha: BASE } });
    await ask("editor", { route: "branch", method: "POST", body: () => ({ type: "branch-update", clientId, branch: "old", headSha: MAIN, isDeleted: true }) });

    const seenBy = async (who: Who) => {
      const { events } = (await (await ask(who, { route: "events", method: "GET" })).json()) as {
        events: { eventType: string; payload: Record<string, unknown> }[];
      };
      return events.filter(({ eventType }) => /ROLE|VISIBILITY|DELETE/.test(eventType));
    };
    // The entries are written after the answer.
    await vi.waitFor(async () => expect((await seenBy("owner")).length).toBe(7));
    const all = await seenBy("owner");
    expect(all.find(({ eventType }) => eventType === "BRANCH_DELETE")?.payload).toEqual({ branch: "old" });
    expect(all.filter(({ eventType }) => eventType === "ROLE_CHANGE")).toHaveLength(2);
    expect((await seenBy("viewer")).map(({ eventType }) => eventType)).not.toContain("ROLE_CHANGE");
    expect((await seenBy("viewer")).length).toBe(all.length - 2);
  });

  it("keeps a room without an owner public", async () => {
    await prisma.room.create({ data: { id: `${roomId}-open` } });
    const route = (await import("./[roomId]/route")) as { GET: typeof import("./[roomId]/route").GET; PATCH: typeof import("./[roomId]/route").PATCH };
    const context = { params: Promise.resolve({ roomId: `${roomId}-open` }) };
    vi.mocked(auth as () => Promise<unknown>).mockResolvedValue({ user: { id: users.editor } });
    const request = (init?: { method: string; body: string }) => new NextRequest("http://localhost/api/rooms/x", init);
    expect(await (await route.GET(request(), context)).json()).toEqual({ name: null, isPublic: true, hasOwner: false, isOwner: false });
    expect((await route.PATCH(request({ method: "PATCH", body: '{"isPublic":false}' }), context)).status).toBe(403);
    await prisma.room.delete({ where: { id: `${roomId}-open` } });
  });

  it("does not tell the name of the room to somebody who followed it and lost access", async () => {
    const { getDueSubscriptions, getUserSubscriptions, upsertRoomSubscription } = await import("@/lib/db/roomRepository");
    await upsertRoomSubscription(roomId, users.stranger!, "HOURLY");
    await upsertRoomSubscription(roomId, users.viewer!, "HOURLY");
    const due = (await getDueSubscriptions("HOURLY", new Date())).filter((entry) => entry.roomId === roomId);
    expect(due.map(({ userId }) => userId)).toEqual([users.viewer]);
    expect(await getUserSubscriptions(users.stranger!)).toMatchObject([{ roomId, roomSlug: null, roomName: null }]);
    expect(await getUserSubscriptions(users.viewer!)).toMatchObject([{ roomId, roomName }]);
  });

  it("asks owners by membership for the password once", async () => {
    await prisma.room.update({ where: { id: roomId }, data: { passwordHash: "hash" } });
    await prisma.roomMembership.update({ where: { roomId_userId: { roomId, userId: users.editor! } }, data: { role: "OWNER" } });
    const unlock = `${ROOM_UNLOCK_COOKIE_NAME}=${grantRoomUnlock(undefined, roomId)}`;
    for (const route of ["members", "share-links"]) {
      expect((await ask("editor", { route, method: "GET" })).status).toBe(401);
      expect((await ask("editor", { route, method: "GET" }, unlock)).status).toBe(200);
    }
    expect((await ask("editor", { route: "invitations", method: "POST", body: () => ({}) }, unlock)).status).toBe(201);
    // A share link is no replacement for the password.
    expect((await ask("guest", { route: "commits", method: "GET" })).status).toBe(401);
    expect((await ask("guest", { route: "commits", method: "GET" }, unlock)).status).toBe(200);
    await prisma.room.update({ where: { id: roomId }, data: { passwordHash: null } });
  });

  it("ends the access of guests when a link expires or is revoked", async () => {
    const read = async (who: Who) => (await ask(who, { route: "commits", method: "GET" })).status;
    await prisma.shareLink.update({ where: { id: links.branchGuest }, data: { expiresAt: new Date(Date.now() - 1) } });
    expect([await read("branchGuest"), await read("commitGuest")]).toEqual([401, 200]);
    expect((await ask("owner", { route: "share-links", method: "DELETE" })).status).toBe(200);
    expect([await read("commitGuest"), await read("guest"), await read("signedInGuest")]).toEqual([401, 401, 403]);
  });

  it("lets members leave and only the owner delete, and tells nobody else the name", async () => {
    // The earlier tests have changed a role and ended the links.
    await prisma.roomMembership.update({ where: { roomId_userId: { roomId, userId: users.editor! } }, data: { role: "EDITOR" } });
    links.guest = links.signedInGuest = await share({ scope: "ROOM" });
    links.branchGuest = await share({ scope: "BRANCH", branches: ["feature"], permission: "ADMIN" });
    links.commitGuest = await share({ scope: "COMMIT", commitSha: FEATURE });

    for (const row of [...LAST_ROWS].reverse()) {
      // Deleting is asked first: whoever is refused it must still be a member afterwards.
      const answers: Partial<Record<Who, string>> = {};
      for (const who of [...WHO].reverse()) {
        if (row.route === "" && who === "owner") continue;
        const res = await ask(who, row);
        answers[who] = String(res.status);
        expect(await res.text()).not.toContain(roomName);
      }
      const expected = row.answers.split(/\s+/);
      WHO.forEach((who, index) => { if (answers[who]) expect([who, answers[who]]).toEqual([who, expected[index]]); });
    }
    // Who has left a private room is a stranger to it.
    for (const who of ["editor", "committer", "viewer"] as const) {
      const res = await ask(who, { route: "", method: "GET" });
      expect(res.status).toBe(403);
      expect(await res.text()).not.toContain(roomName);
    }

    expect((await ask("owner", { route: "", method: "DELETE" })).status).toBe(204);
    expect((await ask("owner", { route: "", method: "DELETE" })).status).toBe(404);
    expect((await ask("owner", { route: "commits", method: "POST", body: newCommit("main", MAIN) })).status).toBe(410);
    expect(await prisma.room.findUnique({ where: { id: roomId } })).toBeNull();
  });
});
