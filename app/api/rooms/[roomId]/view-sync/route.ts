/**
 * POST /api/rooms/[roomId]/view-sync
 *
 * Broadcasts the presenter's viewport transform to followers (P080).
 * Called at up to 8 Hz while presenter mode is active; the client is
 * responsible for throttling.
 *
 * Body: `{ clientId, vpt, branch?, headSha? }`
 */

import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { validate } from "@/lib/api/validate";
import { apiError, ApiErrorCode } from "@/lib/api/errors";
import { WsViewSyncSchema } from "@/lib/api/wsSchemas";
import { accessRoom, broadcastFrom, mayUseBranch } from "@/lib/server/requestAccess";

export const ViewSyncRequestSchema = WsViewSyncSchema.extend({
  clientId: z.string().min(1).max(64),
});

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ roomId: string }> },
) {
  const { roomId: roomIdOrSlug } = await params;

  const body: unknown = await req.json().catch(() => null);
  if (body === null) {
    return apiError(ApiErrorCode.INVALID_JSON, "Invalid JSON", 400);
  }

  const v = validate(ViewSyncRequestSchema, body);
  if (!v.success) return v.response;

  const { clientId, vpt, branch, headSha } = v.data;

  const access = await accessRoom(req, roomIdOrSlug, { needs: "join", mayBeNew: true });
  if (access.refusal) return access.refusal;
  const { roomId } = access;
  if (!mayUseBranch(access, branch)) {
    return apiError(ApiErrorCode.FORBIDDEN, "The share link does not cover this branch", 403);
  }

  broadcastFrom(
    access,
    {
      type: "view-sync",
      vpt,
      branch,
      headSha: headSha ?? null,
      senderId: clientId,
      roomId,
    },
    clientId,
  );

  return new NextResponse(null, { status: 204 });
}
