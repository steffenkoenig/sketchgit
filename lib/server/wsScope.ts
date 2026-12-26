/**
 * wsScope – which realtime messages a connected client may send and receive.
 *
 * A client that joined through a branch or commit share link sees only that
 * part of the room. Everyone else in the room sees everything.
 */
import type { RoomSnapshot } from "../db/dbLoadSnapshot.js";
import type { WsMessage } from "../sketchgit/types.js";
import type { AccessScope } from "./roomAccess.js";

export interface WsScope extends AccessScope {
  clientId: string;
  role: string;
  currentBranch: string;
}

/** Messages about the people in the room or the connection itself, not about its content. */
const CONTENT_FREE_TYPES = new Set(["presence", "profile", "user-left", "role-update", "ping", "error"]);

function seesWholeRoom(client: AccessScope): boolean {
  return client.shareScope === null || client.shareScope === "ROOM";
}

/**
 * Whether the client may take part in the exchange of git state between
 * clients. The state always covers the whole room, and the receiver adopts it.
 */
export function maySendState(client: WsScope): boolean {
  return seesWholeRoom(client) && client.role !== "VIEWER";
}

/** The branch a broadcast is about; drawing messages belong to the sender's current branch. */
function branchOf(message: WsMessage, sender: WsScope | undefined): string | undefined {
  if (message.type === "commit") return (message.commit as { branch?: string } | undefined)?.branch;
  if (message.type === "branch-update") return message.branch as string | undefined;
  return sender?.currentBranch;
}

/**
 * Whether a message broadcast to the room goes to this client.
 * @param sender  the client the message comes from, if it is connected to this instance
 */
export function mayReceive(client: WsScope, message: WsMessage, sender: WsScope | undefined): boolean {
  if (message.type === "fullsync") return message.targetId === client.clientId && seesWholeRoom(client);
  if (message.type === "fullsync-request") return maySendState(client);
  const onlyBranches = message.onlyBranches as string[] | undefined;
  if (onlyBranches && !onlyBranches.includes(client.currentBranch)) return false;
  if (seesWholeRoom(client) || CONTENT_FREE_TYPES.has(message.type)) return true;
  if (client.shareScope === "COMMIT") return false;
  const branch = branchOf(message, sender);
  return branch !== undefined && (client.allowedBranches ?? []).includes(branch);
}

type Position = { branch?: string | null; headSha?: string | null };

/** The message without the branches of other people that the client may not see. */
export function withoutHiddenBranches(client: WsScope, message: WsMessage): WsMessage {
  if (seesWholeRoom(client)) return message;
  const strip = <T extends Position>(position: T): T =>
    position.branch && client.allowedBranches?.includes(position.branch)
      ? position
      : { ...position, branch: undefined, headSha: undefined };
  if (message.type === "profile") return strip(message as WsMessage & Position);
  if (message.type === "presence") return { ...message, clients: (message.clients as Position[]).map(strip) };
  return message;
}

/** The given commits and everything they were created from or merged with. */
export function historyOf<T extends { sha: string; parent: string | null; parents: string[] }>(
  heads: string[], find: (sha: string) => T | undefined,
): Map<string, T> {
  const history = new Map<string, T>();
  const pending = [...heads];
  while (pending.length > 0) {
    const commit = find(pending.pop()!);
    if (!commit || history.has(commit.sha)) continue;
    history.set(commit.sha, commit);
    pending.push(...(commit.parent ? [commit.parent] : []), ...commit.parents);
  }
  return history;
}

/** The part of the stored room state somebody may see. */
export function scopeSnapshot(client: AccessScope, snapshot: RoomSnapshot): RoomSnapshot {
  if (seesWholeRoom(client)) return snapshot;

  if (client.shareScope === "COMMIT") {
    const sha = client.allowedCommitSha;
    const commit = sha ? snapshot.commits[sha] : undefined;
    return { commits: sha && commit ? { [sha]: commit } : {}, branches: {}, HEAD: sha ?? "", detached: sha };
  }

  const allowed = client.allowedBranches ?? [];
  const branches = Object.fromEntries(Object.entries(snapshot.branches).filter(([name]) => allowed.includes(name)));
  const commits = Object.fromEntries(historyOf(Object.values(branches), (sha) => snapshot.commits[sha]));
  const HEAD = allowed.includes(snapshot.HEAD) ? snapshot.HEAD : (Object.keys(branches)[0] ?? allowed[0] ?? "main");
  return { commits, branches, HEAD, detached: null };
}
