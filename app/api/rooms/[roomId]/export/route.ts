/**
 * GET /api/rooms/[roomId]/export?format=png|svg&sha=<commitSha>
 *
 * P039 – Export a room's canvas as a PNG or SVG file.
 * P068 – Uses apiError() for structured error responses.
 * P070 – Adds Cache-Control + ETag headers for SHA-addressed exports.
 *
 * When `sha` is omitted the room's current HEAD commit is used.
 * For public rooms no authentication is required.
 * Delta commits (P033) are reconstructed by replaying the delta chain.
 */
import { NextRequest, NextResponse } from "next/server";
import type { z } from "zod";
import { validate } from "@/lib/api/validate";
import { apiError, ApiErrorCode } from "@/lib/api/errors";
import { revalidatedHeaders, mutableHeaders } from "@/lib/api/cacheHeaders";
import {
  getCommitShaInRoom,
  getBranchHeads,
  getRoomHeadSha,
  resolveCommitCanvas,
} from "@/lib/db/roomRepository";
import { ExportQuerySchema, ExportBodySchema } from "@/lib/api/exportSchema";
import { migrateCanvasJson } from "@/lib/sketchgit/git/canvasSchemaMigrations";
import { SchemaVersionTooNewError } from "@/lib/sketchgit/git/canvasSchemaVersion";
import { CanvasNotRenderableError, MAX_EXPORT_JSON_LENGTH } from "@/lib/export/renderableCanvas";
import { RenderQueueFullError } from "@/lib/export/renderQueue";
import { getVisibleShas } from "@/lib/db/visibleCommits";
import type { AccessScope } from "@/lib/server/roomAccess";
import { accessRoom } from "@/lib/server/requestAccess";

// Re-export schemas so that lib/api/openapi.ts can import them without
// transitively pulling in canvasRenderer (→ fabric/node → jsdom/canvas native
// modules).  Schemas live in lib/api/exportSchema.ts; this re-export keeps the
// public import surface at the route file (P062 convention).
export { ExportQuerySchema, ExportBodySchema };

type ExportFormat = z.infer<typeof ExportBodySchema>["format"];
type ExportTheme = z.infer<typeof ExportBodySchema>["theme"];

const CONTENT_TYPES: Record<ExportFormat, string> = {
  png: "image/png",
  svg: "image/svg+xml",
  pdf: "application/pdf",
};

/** Room for `format`, `theme` and JSON whitespace around the canvas itself. */
const MAX_BODY_BYTES = MAX_EXPORT_JSON_LENGTH + 1024;

/** Renders the canvas and wraps the file, or the reason it failed, in a response. */
async function exportResponse(
  canvasJson: object,
  { format, theme, roomId }: { format: ExportFormat; theme: ExportTheme; roomId: string },
  cacheHeaders: Record<string, string>,
): Promise<NextResponse> {
  try {
    // Dynamic import keeps fabric/node (and its jsdom/canvas native deps) out of
    // the static module graph, preventing build-time "Failed to collect page data"
    // errors while keeping full functionality at request time.
    const { renderToSVG, renderToPNG, renderToPDF } = await import("@/lib/export/canvasRenderer");
    const render = { svg: renderToSVG, pdf: renderToPDF, png: renderToPNG }[format];
    const file = await render(canvasJson, theme);
    return new NextResponse(typeof file === "string" ? file : new Uint8Array(file), {
      headers: {
        "Content-Type": CONTENT_TYPES[format],
        "Content-Disposition": `attachment; filename="canvas-${encodeURIComponent(roomId)}.${format}"`,
        ...cacheHeaders,
      },
    });
  } catch (err) {
    if (err instanceof CanvasNotRenderableError) {
      return apiError(ApiErrorCode.VALIDATION_ERROR, err.message, 422);
    }
    if (err instanceof RenderQueueFullError) {
      return apiError(ApiErrorCode.RATE_LIMITED, "Too many exports right now. Please try again shortly.", 503, undefined, {
        "Retry-After": "10",
      });
    }
    console.error("[export] render failed", err);
    return apiError(ApiErrorCode.EXPORT_FAILED, "Export failed", 500);
  }
}

/** Reads the request body, giving up as soon as it exceeds `maxBytes`. */
async function readBody(req: NextRequest, maxBytes: number): Promise<string | null> {
  const chunks: Uint8Array[] = [];
  let received = 0;
  const reader = req.body?.getReader();
  if (!reader) return "";
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return Buffer.concat(chunks).toString("utf8");
    received += value.byteLength;
    if (received > maxBytes) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }
}

/** The commit to export when the request names none. */
async function getHeadSha(roomId: string, access: AccessScope): Promise<string | null> {
  if (access.shareScope === "COMMIT") return access.allowedCommitSha;
  if (access.shareScope !== "BRANCH") return getRoomHeadSha(roomId);
  const heads = await getBranchHeads(roomId);
  return access.allowedBranches?.map((name) => heads[name]).find(Boolean) ?? null;
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ roomId: string }> },
) {
  const { roomId: roomIdOrSlug } = await params;
  const rawQuery = Object.fromEntries(req.nextUrl.searchParams.entries());
  const v = validate(ExportQuerySchema, rawQuery);
  if (!v.success) return v.response;

  const { format, sha: reqSha, theme } = v.data;

  const access = await accessRoom(req, roomIdOrSlug, { needs: "read" });
  if (access.refusal) return access.refusal;
  const { roomId } = access;
  const shas = await getVisibleShas(roomId, access);

  // Resolve target commit SHA
  let targetSha: string;
  if (reqSha) {
    const sha = await getCommitShaInRoom(reqSha, roomId);
    if (!sha || (shas && !shas.has(sha))) {
      return apiError(ApiErrorCode.NOT_FOUND, "Commit not found", 404);
    }
    targetSha = sha;

    // P070 – return 304 Not Modified only after confirming the SHA exists and
    // belongs to this room.  The 304 must include the same cache headers so
    // the browser stores them alongside the cached body.
    const ifNoneMatch = req.headers.get("if-none-match");
    if (ifNoneMatch === `"${reqSha}"`) {
      return new NextResponse(null, { status: 304, headers: revalidatedHeaders(reqSha) });
    }
  } else {
    const headSha = await getHeadSha(roomId, access);
    if (!headSha) {
      return apiError(ApiErrorCode.CANVAS_NOT_FOUND, "Room not found or has no commits", 404);
    }
    targetSha = headSha;
  }

  const canvasJson = await resolveCommitCanvas(targetSha, roomId);
  if (!canvasJson) {
    return apiError(ApiErrorCode.CANVAS_NOT_FOUND, "Failed to resolve canvas state", 404);
  }

  // P070 – SHA-addressed exports never change; the browser keeps them.
  // HEAD exports (no sha) must not be cached as the canvas can change at any time.
  return exportResponse(canvasJson, { format, theme, roomId }, reqSha ? revalidatedHeaders(reqSha) : mutableHeaders());
}

/**
 * POST /api/rooms/[roomId]/export
 *
 * Accepts the canvas JSON directly from the browser so that the export works
 * even when the room has not yet been persisted to the database (e.g. when
 * dbEnsureRoom failed transiently on the WebSocket server side).
 *
 * No room or commit database lookup is performed — the caller supplies the
 * canvas state they are already viewing. Rendering is bounded instead: by the
 * body size here and by the limits in lib/export.
 */
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ roomId: string }> },
) {
  const { roomId } = await params;

  const text = await readBody(req, MAX_BODY_BYTES);
  if (text === null) {
    return apiError(ApiErrorCode.VALIDATION_ERROR, "The canvas is too large to export.", 413);
  }
  let body: unknown = null;
  try { body = JSON.parse(text); } catch { /* reported below */ }
  if (body === null) {
    return apiError(ApiErrorCode.INVALID_JSON, "Invalid JSON", 400);
  }
  const v = validate(ExportBodySchema, body);
  if (!v.success) return v.response;

  const { format, theme } = v.data;

  // P085 – migrate legacy (pre-versioning) canvas payloads submitted by an
  // old client; reject a payload from a client newer than this server
  // understands rather than rendering a possibly-corrupted export.
  let canvasJson: object;
  try {
    canvasJson = migrateCanvasJson(v.data.canvasJson);
  } catch (err) {
    if (err instanceof SchemaVersionTooNewError) {
      return apiError(ApiErrorCode.SCHEMA_VERSION_TOO_NEW, err.message, 422);
    }
    throw err;
  }

  return exportResponse(canvasJson, { format, theme, roomId }, mutableHeaders());
}
