import { describe, it, expect, vi } from 'vitest';
import { combineWithRoom, moveBranch, receiveCommit, showNewerVersion } from './incomingCommit';
import type { Commit } from '../types';

const drawing = (...objects: { _id: string; left?: number }[]) =>
  JSON.stringify({ version: '7', objects: objects.map((obj) => ({ type: 'Rect', left: 0, top: 0, ...obj })) });
const EMPTY = drawing();

function makeCommit(sha: string, parent: string | null, canvas = EMPTY, branch = 'main'): Commit {
  return { sha, parent, parents: parent ? [parent] : [], branch, message: sha, ts: 1, canvas, isMerge: false };
}

function makeRepository(...commits: Commit[]) {
  return {
    commits: Object.fromEntries(commits.map((commit) => [commit.sha, commit])),
    branches: Object.fromEntries(commits.map((commit) => [commit.branch, commit.sha])) as Record<string, string>,
    HEAD: 'main',
    detached: null as string | null,
  };
}

const makeCanvas = (onScreen = EMPTY, isDirty = false) =>
  ({ isDirty, getCanvasData: () => onScreen, loadCanvasData: vi.fn<(data: string) => void>() });
const idsOnScreen = (canvas: ReturnType<typeof makeCanvas>) =>
  (JSON.parse(canvas.loadCanvasData.mock.lastCall![0]) as { objects: { _id: string }[] }).objects.map(({ _id }) => _id);

const A = { _id: 'a' };
const B = { _id: 'b' };
const base = makeCommit('base', null, drawing(A));

describe('receiveCommit', () => {
  it('adds what the message leaves out: the sha, the parents and the time', () => {
    const git = makeRepository(base);
    receiveCommit(git, makeCanvas(), 'next', { branch: 'main', message: 'x', canvas: EMPTY, parent: 'base' }, true);
    expect(git.commits.next).toMatchObject({ sha: 'next', parents: ['base'], ts: expect.any(Number), isMerge: false });
  });

  it('moves the branch and shows the drawing', () => {
    const git = makeRepository(base);
    const canvas = makeCanvas(base.canvas);
    receiveCommit(git, canvas, 'next', makeCommit('next', 'base', drawing(A, B)), false);
    expect(git.branches.main).toBe('next');
    expect(idsOnScreen(canvas)).toEqual(['a', 'b']);
  });

  it('leaves the drawing to the live connection', () => {
    const git = makeRepository(base);
    const canvas = makeCanvas(base.canvas);
    receiveCommit(git, canvas, 'next', makeCommit('next', 'base'), true);
    expect(git.branches.main).toBe('next');
    expect(canvas.loadCanvasData).not.toHaveBeenCalled();
  });

  it('keeps what the user has not committed yet', () => {
    const git = makeRepository(base);
    const canvas = makeCanvas(drawing(A, { _id: 'mine' }), true);
    receiveCommit(git, canvas, 'next', makeCommit('next', 'base', drawing(A, B)), false);
    expect(idsOnScreen(canvas).sort()).toEqual(['a', 'b', 'mine']);
  });

  it('leaves branch and drawing alone when both changed the same thing', () => {
    const git = makeRepository(base);
    const canvas = makeCanvas(drawing({ _id: 'a', left: 10 }), true);
    const isTaken = receiveCommit(git, canvas, 'next', makeCommit('next', 'base', drawing({ _id: 'a', left: 99 })), false);
    expect(isTaken).toBe(false);
    expect(git.branches.main).toBe('base');
    expect(git.commits.next).toBeDefined();
    expect(canvas.loadCanvasData).not.toHaveBeenCalled();
  });

  it('does not move the branch when the user has committed something else in the meantime', () => {
    const git = makeRepository(base, makeCommit('mine', 'base'));
    receiveCommit(git, makeCanvas(), 'next', makeCommit('next', 'base'), false);
    expect(git.branches.main).toBe('mine');
  });

  it('replaces the empty commit every new room starts with', () => {
    const git = makeRepository(makeCommit('own-start', null));
    receiveCommit(git, makeCanvas(), 'first', makeCommit('first', 'their-start', drawing(A)), false);
    expect(git.branches.main).toBe('first');
    expect(Object.keys(git.commits)).toEqual(['first']);
  });

  it('adds a new branch without touching the drawing', () => {
    const git = makeRepository(base);
    const canvas = makeCanvas();
    receiveCommit(git, canvas, 'other', makeCommit('other', 'base', EMPTY, 'idea'), false);
    expect(git.branches).toEqual({ main: 'base', idea: 'other' });
    expect(canvas.loadCanvasData).not.toHaveBeenCalled();
  });

  it('does not touch the drawing while an old commit is on screen', () => {
    const git = { ...makeRepository(base), detached: 'base' };
    const canvas = makeCanvas();
    receiveCommit(git, canvas, 'next', makeCommit('next', 'base'), false);
    expect(git.branches.main).toBe('next');
    expect(canvas.loadCanvasData).not.toHaveBeenCalled();
  });
});

describe('combineWithRoom', () => {
  const makeModel = (...commits: Commit[]) => ({ ...makeRepository(...commits), generateSha: () => 'new' });
  const C = { _id: 'c' };

  it('combines two commits made at the same time in a merge commit', () => {
    const git = makeModel(base, makeCommit('mine', 'base', drawing(A, B)));
    const canvas = makeCanvas(drawing(A, B));
    const theirs = makeCommit('theirs', 'base', drawing(A, C));
    expect(combineWithRoom(git, canvas, 'mine', theirs, false)).toEqual({ sha: 'new' });
    expect(git.branches.main).toBe('new');
    expect(git.commits.new).toMatchObject({ parent: 'mine', parents: ['mine', 'theirs'], isMerge: true });
    expect(idsOnScreen(canvas).sort()).toEqual(['a', 'b', 'c']);
  });

  it('works when the commits in between are not known yet', () => {
    const git = makeModel(base, makeCommit('mine', 'base', drawing(A, B)));
    combineWithRoom(git, makeCanvas(), 'mine', makeCommit('theirs', 'unknown', drawing(C)), false);
    const ids = (JSON.parse(git.commits.new.canvas) as { objects: { _id: string }[] }).objects.map(({ _id }) => _id);
    expect(ids.sort()).toEqual(['b', 'c']);
  });

  it("moves the user's version to a branch of its own when both changed the same thing", () => {
    const mine = makeCommit('mine', 'base', drawing({ _id: 'a', left: 10 }));
    const git = makeModel(base, mine);
    git.branches['main-2'] = 'base';
    const theirs = makeCommit('theirs', 'base', drawing({ _id: 'a', left: 99 }));
    const canvas = makeCanvas(mine.canvas);
    expect(combineWithRoom(git, canvas, 'mine', theirs, false)).toEqual({ sha: 'new', ownBranch: 'main-3' });
    expect(git.branches).toMatchObject({ main: 'theirs', 'main-3': 'new' });
    expect(git.HEAD).toBe('main-3');
    expect(git.commits.new).toMatchObject({ branch: 'main-3', parent: 'mine', canvas: mine.canvas });
    expect(canvas.loadCanvasData).not.toHaveBeenCalled();
  });

  it('has nothing to do when the branch contains the other commit already', () => {
    const theirs = makeCommit('theirs', 'base');
    const git = makeModel(base, theirs, { ...makeCommit('merged', 'mine'), parents: ['mine', 'theirs'] });
    expect(combineWithRoom(git, makeCanvas(), 'mine', theirs, false)).toEqual({ sha: null });
    expect(git.branches.main).toBe('merged');
  });

  it('follows the branch when somebody else has combined both already', () => {
    const git = makeModel(base, makeCommit('mine', 'base'));
    const merged = { ...makeCommit('merged', 'theirs'), parents: ['theirs', 'mine'] };
    expect(combineWithRoom(git, makeCanvas(), 'mine', merged, false)).toEqual({ sha: null });
    expect(git.branches.main).toBe('merged');
  });
});

describe('moveBranch', () => {
  it('shows the earlier version after a rollback and keeps what is not committed', () => {
    const git = makeRepository(base, makeCommit('next', 'base', drawing(A, B)));
    const canvas = makeCanvas(drawing(A, B, { _id: 'mine' }), true);
    expect(moveBranch(git, canvas, 'main', 'base', false)).toBe(true);
    expect(idsOnScreen(canvas).sort()).toEqual(['a', 'mine']);
  });
});

describe('showNewerVersion', () => {
  it('keeps strokes drawn while the room was loading', () => {
    const canvas = makeCanvas(drawing({ _id: 'mine' }), true);
    expect(showNewerVersion(canvas, undefined, drawing(A))).toBe(true);
    expect(idsOnScreen(canvas).sort()).toEqual(['a', 'mine']);
  });
});
