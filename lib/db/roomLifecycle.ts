/** Naming, deleting and leaving a drawing. */
import { prismaWrite } from "@/lib/db/prisma";
import { forgetResolvedRooms } from "@/lib/db/roomRepository";

export async function setRoomName(roomId: string, name: string | null): Promise<void> {
  await prismaWrite.room.update({ where: { id: roomId }, data: { name } });
}

/** Delete a room with everything in it, and remember its addresses so that it is not created again. */
export async function deleteRoom(roomId: string): Promise<void> {
  const room = await prismaWrite.room.findUnique({ where: { id: roomId }, select: { slug: true } });
  if (!room) return;
  const addresses = [roomId, ...(room.slug ? [room.slug] : [])];
  await prismaWrite.$transaction([
    prismaWrite.deletedRoom.createMany({ data: addresses.map((id) => ({ id })), skipDuplicates: true }),
    // Cascades to commits, branches, comments, share links, invitations, subscriptions and members.
    prismaWrite.room.deleteMany({ where: { id: roomId } }),
  ]);
  forgetResolvedRooms(...addresses);
}

export type LeaveResult = "left" | "not-a-member" | "creator";

/** A member takes the drawing out of their list. The one who made it can only delete it. */
export async function leaveRoom(roomId: string, userId: string): Promise<LeaveResult> {
  const room = await prismaWrite.room.findUnique({ where: { id: roomId }, select: { ownerId: true } });
  if (room?.ownerId === userId) return "creator";
  const { count } = await prismaWrite.roomMembership.deleteMany({ where: { roomId, userId } });
  if (count === 0) return "not-a-member";
  await prismaWrite.roomSubscription.deleteMany({ where: { roomId, userId } });
  return "left";
}
