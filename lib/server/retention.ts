/**
 * Whether this deployment deletes inactive rooms. Only server.ts runs the cleanup job; a
 * serverless deployment never deletes, so the app must not say that it does.
 *
 * On `globalThis` for the same reason as wsRoomBroadcaster: the routes have their own modules.
 */
const scope = globalThis as typeof globalThis & { sketchgitCleanupDays?: number };

export function announceCleanup(days: number): void {
  scope.sketchgitCleanupDays = days;
}

/** After how many days without activity rooms are deleted here, or null when they never are. */
export function cleanupAfterDays(): number | null {
  return scope.sketchgitCleanupDays ?? null;
}
