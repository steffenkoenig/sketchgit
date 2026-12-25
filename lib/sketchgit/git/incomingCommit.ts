/**
 * Takes over commits other people made: into the history, the branch they belong to and, where the
 * live connection does not do that already, into the drawing on screen.
 */

import type { Commit } from '../types';
import type { GitModel } from './gitModel';
import { threeWayMerge } from './mergeEngine';

type Repository = Pick<GitModel, 'commits' | 'branches' | 'HEAD' | 'detached'>;

interface DrawingOnScreen {
  readonly isDirty: boolean;
  getCanvasData(): string;
  loadCanvasData(data: string): void;
}

const EMPTY_DRAWING = '{"objects":[]}';

/**
 * Show a newer version of the drawing and keep what the user has not committed yet.
 * @param base – the version the user started from
 * @returns false when both changed the same thing; the drawing is left alone then.
 */
export function showNewerVersion(canvas: DrawingOnScreen, base: string | undefined, newer: string): boolean {
  if (!canvas.isDirty) {
    canvas.loadCanvasData(newer);
    return true;
  }
  const merged = threeWayMerge(base ?? EMPTY_DRAWING, canvas.getCanvasData(), newer);
  if (!('result' in merged)) return false;
  canvas.loadCanvasData(merged.result);
  return true;
}

function isEmptyDrawing(json: string): boolean {
  try {
    return ((JSON.parse(json) as { objects?: unknown[] }).objects ?? []).length === 0;
  } catch {
    return false;
  }
}

/** Everybody who opens a room starts with an empty commit of their own. */
function isOwnBeginning(commit: Commit | undefined): boolean {
  return commit !== undefined && commit.parent === null && isEmptyDrawing(commit.canvas);
}

/** Remove the client's own empty beginning from the history once the room's history has replaced it. */
export function dropReplacedBeginning(git: Repository, sha: string | undefined): void {
  if (sha === undefined || !isOwnBeginning(git.commits[sha])) return;
  const isInUse = git.detached === sha
    || Object.values(git.branches).includes(sha)
    || Object.values(git.commits).some(({ parent, parents }) => parent === sha || parents?.includes(sha));
  if (!isInUse) delete git.commits[sha];
}

/** True when the branch can move from `head` to the commit without leaving anything behind. */
function continuesFrom(git: Repository, head: string, commit: Commit): boolean {
  if (commit.parent === head || commit.parents.includes(head)) return true;
  // In a new room the first one who commits something sets the beginning for all.
  return isOwnBeginning(git.commits[head]) && (commit.parent === null || !(commit.parent in git.commits));
}

/**
 * @param isLive – true when a live connection keeps the drawing on screen up to date
 * @returns false when the commit is in conflict with uncommitted changes on the same branch
 */
export function receiveCommit(
  git: Repository, canvas: DrawingOnScreen, sha: string, data: unknown, isLive: boolean,
): boolean {
  const received = data as Partial<Commit> & Pick<Commit, 'branch' | 'message' | 'canvas'>;
  const parent = received.parent ?? null;
  // The message carries neither the sha nor, when it comes from the live connection, the time.
  const commit: Commit = {
    ...received,
    sha,
    parent,
    parents: received.parents ?? (parent ? [parent] : []),
    ts: received.ts ?? Date.now(),
    isMerge: received.isMerge ?? false,
  };
  const head = git.branches[commit.branch];
  const isNext = head === undefined || continuesFrom(git, head, commit);
  git.commits[sha] = commit;
  if (!isNext) return true;

  const isOnScreen = git.detached === null && git.HEAD === commit.branch;
  if (isOnScreen && !isLive && !showNewerVersion(canvas, git.commits[head]?.canvas, commit.canvas)) return false;
  git.branches[commit.branch] = sha;
  dropReplacedBeginning(git, head);
  return true;
}
