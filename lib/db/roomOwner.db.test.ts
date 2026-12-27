/** The owner of a room, against a real PostgreSQL. Locally set TEST_DATABASE_URL to a migrated database. */
import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

const url = process.env.TEST_DATABASE_URL;
if (url) process.env.DATABASE_URL = url;

vi.mock("@/lib/auth", () => ({ auth: vi.fn() }));

describe.skipIf(!url)("room owner (database)", async () => {
  const { prisma } = await import("@/lib/db/prisma");
  const repo = await import("./roomRepository");
  const { auth } = await import("@/lib/auth");
  const { POST: invite } = await import("@/app/api/rooms/[roomId]/invitations/route");
  const rooms: string[] = [];
  const users: string[] = [];
  let roomId = "";
  let creator = "";
  let other = "";

  const addUser = async () => {
    const { id } = await prisma.user.create({ data: { email: `${randomUUID()}@example.com`, name: "Test" } });
    users.push(id);
    return id;
  };
  const inviteAs = async (userId: string) => {
    vi.mocked(auth as () => Promise<unknown>).mockResolvedValue({ user: { id: userId } });
    const req = new NextRequest(`http://localhost/api/rooms/${roomId}/invitations`, { method: "POST", body: "{}" });
    return (await invite(req, { params: Promise.resolve({ roomId }) })).status;
  };
  const roleOf = async (userId: string | null) => {
    const access = await repo.checkRoomAccess(roomId, userId);
    return access.allowed ? access.role : access.reason;
  };

  beforeEach(async () => {
    vi.stubEnv("AUTH_SECRET", "test-secret");
    roomId = `owner-${randomUUID().slice(0, 8)}`;
    rooms.push(roomId);
    creator = await addUser();
    other = await addUser();
  });
  afterAll(async () => {
    vi.unstubAllEnvs();
    await prisma.room.deleteMany({ where: { id: { in: rooms } } });
    await prisma.user.deleteMany({ where: { id: { in: users } } });
    await prisma.$disconnect();
  });

  it("lets the creator of a new room invite people right away", async () => {
    // Pages ask for the room before it exists.
    expect(await inviteAs(creator)).toBe(404);
    await repo.ensureRoom(roomId, creator);
    expect(await inviteAs(creator)).toBe(201);
    expect(await inviteAs(other)).toBe(403);
  });

  it("keeps the creator owner of a private room and next to a membership with a lower role", async () => {
    await repo.ensureRoom(roomId, creator);
    await prisma.room.update({ where: { id: roomId }, data: { isPublic: false } });
    expect(await roleOf(creator)).toBe("OWNER");
    await repo.addRoomMember(roomId, creator, "VIEWER");
    expect(await roleOf(creator)).toBe("OWNER");
    expect(await roleOf(other)).toBe("NOT_A_MEMBER");
    expect((await repo.getUserRooms(creator)).map((room) => room.role)).toEqual(["OWNER"]);
  });

  it("has no owner when nobody was signed in or the creator deleted the account", async () => {
    await repo.ensureRoom(roomId, null);
    expect(await roleOf(null)).toBe("EDITOR");
    expect(await roleOf(other)).toBe("EDITOR");

    roomId = `${roomId}-2`;
    rooms.push(roomId);
    await repo.ensureRoom(roomId, creator);
    await repo.addRoomMember(roomId, other, "OWNER");
    await prisma.user.delete({ where: { id: creator } });
    expect(await roleOf(null)).toBe("EDITOR");
    expect(await roleOf(other)).toBe("OWNER");
    expect(await repo.setRoomMemberRole(roomId, other, "EDITOR")).toEqual({ ok: false, reason: "LAST_OWNER" });
  });

  it("lists the creator first and changes the role of everybody else", async () => {
    await repo.ensureRoom(roomId, creator);
    await repo.addRoomMember(roomId, other, "OWNER");
    expect(await repo.listRoomMembers(roomId)).toMatchObject([
      { userId: creator, role: "OWNER", isCreator: true },
      { userId: other, role: "OWNER", isCreator: false },
    ]);
    expect(await repo.setRoomMemberRole(roomId, creator, "EDITOR")).toEqual({ ok: false, reason: "LAST_OWNER" });
    expect(await repo.setRoomMemberRole(roomId, other, "VIEWER")).toMatchObject({ ok: true });
    expect(await roleOf(other)).toBe("VIEWER");
  });
});
