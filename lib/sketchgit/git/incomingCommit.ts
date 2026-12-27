/**
 * Takes over commits other people made: into the history, the branch they belong to and, where the
 * live connection does not do that already, into the drawing on screen.
 */

import type { Commit } from '../types';
import type { GitModel } from './gitModel';
import { buildsOn, findLCA, threeWayMerge } from './mergeEngine';

type Repository = Pick<GitModel, 'commits' | 'branches' | 'HEAD' | 'detached'>;

/** A commit as it arrives: without its sha and, over the live connection, without the time. */
type ReceivedCommit = Partial<Commit> & Pick<Commit, 'branch' | 'message' | 'canvas'>;

/** The commit the server has at the end of a branch. */
export type BranchHead = ReceivedCommit & Pick<Commit, 'sha'>;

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
export function isOwnBeginning(commit: Commit | undefined): boolean {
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
  const commit = addCommit(git, sha, data as ReceivedCommit);
  const head = git.branches[commit.branch];
  if (head !== undefined && !continuesFrom(git, head, commit)) return true;
  if (!moveBranch(git, canvas, commit.branch, sha, isLive)) return false;
  dropReplacedBeginning(git, head);
  return true;
}

function addCommit(git: Repository, sha: string, data: ReceivedCommit): Commit {
  const parent = data.parent ?? null;
  const commit: Commit = {
    ...data,
    sha,
    parent,
    parents: data.parents ?? (parent ? [parent] : []),
    ts: data.ts ?? Date.now(),
    isMerge: data.isMerge ?? false,
  };
  git.commits[sha] = commit;
  return commit;
}

/**
 * Point a branch to another commit and show it.
 * @param isLive – true when a live connection keeps the drawing on screen up to date
 * @returns false when that commit is in conflict with uncommitted changes; the branch stays where it is then, so
 *   that the user's next commit does not replace the other version
 */
export function moveBranch(
  git: Repository, canvas: DrawingOnScreen, branch: string, sha: string, isLive: boolean,
): boolean {
  const commit = git.commits[sha];
  const isOnScreen = git.detached === null && git.HEAD === branch;
  const base = git.commits[git.branches[branch]]?.canvas;
  if (commit && isOnScreen && !isLive && !showNewerVersion(canvas, base, commit.canvas)) return false;
  git.branches[branch] = sha;
  return true;
}

export interface Combined {
  /** The commit to send, or null when there is nothing left to combine. */
  sha: string | null;
  /** Set when both changed the same thing: the user's version is on this branch now. */
  ownBranch?: string;
}

/**
 * The user's commit is saved, but somebody else moved its branch on first. Combine both versions in a
 * merge commit. If both changed the same thing, the user's version goes to a branch of its own.
 */
export function combineWithRoom(
  git: Repository & Pick<GitModel, 'generateSha'>, canvas: DrawingOnScreen, sha: string, head: BranchHead, isLive: boolean,
): Combined {
  const { branch } = head;
  const tip = git.branches[branch];
  if (git.commits[head.sha] === undefined) addCommit(git, head.sha, head);
  if (buildsOn(tip, head.sha, git.commits)) return { sha: null };
  if (buildsOn(head.sha, tip, git.commits)) {
    moveBranch(git, canvas, branch, head.sha, isLive);
    return { sha: null };
  }

  const ancestor = findLCA(tip, head.sha, git.commits) ?? git.commits[sha]?.parent ?? '';
  const mine = git.commits[tip].canvas;
  const merged = threeWayMerge(git.commits[ancestor]?.canvas ?? EMPTY_DRAWING, mine, head.canvas);
  const next = git.generateSha();
  if ('result' in merged) {
    addCommit(git, next, {
      branch, message: 'Combined changes',
      canvas: merged.result, parent: tip, parents: [tip, head.sha], isMerge: true,
    });
    moveBranch(git, canvas, branch, next, isLive);
    return { sha: next };
  }

  const ownBranch = freeBranchName(git, branch);
  addCommit(git, next, { branch: ownBranch, message: `Own version of '${branch}'`, canvas: mine, parent: tip });
  git.branches[ownBranch] = next;
  git.branches[branch] = head.sha;
  if (git.detached === null && git.HEAD === branch) git.HEAD = ownBranch;
  return { sha: next, ownBranch };
}

function freeBranchName(git: Repository, branch: string): string {
  let count = 2;
  while (git.branches[`${branch}-${count}`] !== undefined) count++;
  return `${branch}-${count}`;
}
