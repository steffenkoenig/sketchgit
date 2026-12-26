/** visibleCommits – the commits a share link gives access to. */
import { prismaRead } from "@/lib/db/prisma";
import type { AccessScope } from "@/lib/server/roomAccess";
import { historyOf } from "@/lib/server/wsScope";

/** The SHAs somebody may see, or null when it is the whole room. */
export async function getVisibleShas(roomId: string, scope: AccessScope): Promise<Set<string> | null> {
  if (scope.shareScope === "COMMIT") return new Set(scope.allowedCommitSha ? [scope.allowedCommitSha] : []);
  if (scope.shareScope !== "BRANCH") return null;

  const [heads, commits] = await Promise.all([
    prismaRead.branch.findMany({
      where: { roomId, name: { in: scope.allowedBranches ?? [] } }, select: { headSha: true },
    }),
    prismaRead.commit.findMany({ where: { roomId }, select: { sha: true, parentSha: true, parents: true } }),
  ]);
  const bySha = new Map(commits.map(({ parentSha: parent, ...commit }) => [commit.sha, { ...commit, parent }]));
  return new Set(historyOf(heads.map(({ headSha }) => headSha), (sha) => bySha.get(sha)).keys());
}
