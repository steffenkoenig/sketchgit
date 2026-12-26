import { describe, expect, it } from "vitest";
import type { RoomSnapshot } from "../db/dbLoadSnapshot";
import type { WsMessage } from "../sketchgit/types";
import { mayReceive, maySendState, scopeSnapshot, withoutHiddenBranches, type WsScope } from "./wsScope";

const client = (overrides: Partial<WsScope> = {}): WsScope => ({
  clientId: "me", role: "EDITOR", currentBranch: "main",
  shareScope: null, allowedBranches: null, allowedCommitSha: null, ...overrides,
});
const branchGuest = client({ shareScope: "BRANCH", allowedBranches: ["feature"] });
const commitGuest = client({ shareScope: "COMMIT", allowedCommitSha: "b", role: "VIEWER" });
const message = (type: string, rest: object = {}) => ({ type, ...rest }) as unknown as WsMessage;

/** main: a ← b;  feature: a ← c, merged with d from other. */
const snapshot = {
  commits: Object.fromEntries(
    [["a", null, []], ["b", "a", ["a"]], ["c", "a", ["a", "d"]], ["d", null, []], ["e", "d", []]].map(
      ([sha, parent, parents]) => [sha, { sha, parent, parents }],
    ),
  ),
  branches: { main: "b", feature: "c", other: "e" },
  HEAD: "main",
  detached: null,
} as unknown as RoomSnapshot;

describe("scopeSnapshot", () => {
  it("returns everything for full access", () => {
    expect(scopeSnapshot(client(), snapshot)).toBe(snapshot);
    expect(scopeSnapshot(client({ shareScope: "ROOM" }), snapshot)).toBe(snapshot);
  });

  it("returns a shared branch with its history only", () => {
    const { commits, branches, HEAD } = scopeSnapshot(branchGuest, snapshot);
    expect(Object.keys(commits).sort()).toEqual(["a", "c", "d"]);
    expect(branches).toEqual({ feature: "c" });
    expect(HEAD).toBe("feature");
  });

  it("returns the shared commit only, and nothing when it is gone", () => {
    expect(scopeSnapshot(commitGuest, snapshot)).toMatchObject({ commits: { b: { sha: "b" } }, branches: {}, detached: "b" });
    expect(scopeSnapshot({ ...commitGuest, allowedCommitSha: "x" }, snapshot).commits).toEqual({});
  });
});

describe("mayReceive", () => {
  const sender = (currentBranch: string) => client({ clientId: "other", currentBranch });

  it("sends every broadcast to clients with full access", () => {
    expect(mayReceive(client(), message("draw"), undefined)).toBe(true);
    expect(mayReceive(client({ role: "VIEWER" }), message("commit", { commit: { branch: "x" } }), undefined)).toBe(true);
  });

  it("sends git state only to the client it is meant for", () => {
    expect(mayReceive(client(), message("fullsync", { targetId: "me" }), undefined)).toBe(true);
    expect(mayReceive(client(), message("fullsync", { targetId: "other" }), undefined)).toBe(false);
    expect(mayReceive(client(), message("fullsync"), undefined)).toBe(false);
    expect(mayReceive(branchGuest, message("fullsync", { targetId: "me" }), undefined)).toBe(false);
  });

  it("limits a branch guest to that branch", () => {
    expect(mayReceive(branchGuest, message("commit", { commit: { branch: "feature" } }), undefined)).toBe(true);
    expect(mayReceive(branchGuest, message("commit", { commit: { branch: "main" } }), sender("feature"))).toBe(false);
    expect(mayReceive(branchGuest, message("branch-update", { branch: "main" }), sender("feature"))).toBe(false);
    expect(mayReceive(branchGuest, message("draw"), sender("feature"))).toBe(true);
    expect(mayReceive(branchGuest, message("draw"), sender("main"))).toBe(false);
    expect(mayReceive(branchGuest, message("draw"), undefined)).toBe(false);
  });

  it("sends a commit guest nothing about the content", () => {
    expect(mayReceive(commitGuest, message("presence"), undefined)).toBe(true);
    for (const type of ["draw", "commit", "branch-update", "cursor", "fullsync-request"]) {
      expect(mayReceive(commitGuest, message(type), sender("main"))).toBe(false);
    }
  });
});

describe("maySendState", () => {
  it("is for clients that see the whole room and may edit it", () => {
    expect(maySendState(client())).toBe(true);
    expect(maySendState(client({ role: "VIEWER" }))).toBe(false);
    expect(maySendState(branchGuest)).toBe(false);
  });
});

describe("messages from and about branches", () => {
  it("brings what guests of a branch do only to those who are on it", () => {
    const drawing = message("draw", { onlyBranches: ["feature"] });
    expect(mayReceive(client({ currentBranch: "feature" }), drawing, undefined)).toBe(true);
    expect(mayReceive(client(), drawing, undefined)).toBe(false);
  });

  it("does not tell guests which other branches people are on", () => {
    const people = message("presence", { clients: [{ branch: "main", headSha: "b" }, { branch: "feature", headSha: "c" }] });
    expect(withoutHiddenBranches(client(), people)).toBe(people);
    expect(withoutHiddenBranches(branchGuest, people).clients).toEqual([{}, { branch: "feature", headSha: "c" }]);
    expect(withoutHiddenBranches(commitGuest, people).clients).toEqual([{}, {}]);
    expect(withoutHiddenBranches(branchGuest, message("profile", { name: "A", branch: "main" }))).toEqual({ type: "profile", name: "A" });
  });
});
