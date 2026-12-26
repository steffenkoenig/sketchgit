/// <reference types="vitest" />
// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ShareForm } from "./ShareForm";
import type { SharePermission, ShareScope } from "./shareModalTypes";

vi.mock("next-intl", () => ({ useTranslations: () => (key: string) => key }));

const show = (scope: ShareScope, permission: SharePermission, isPublicRoom = true) => {
  const set = vi.fn();
  render(
    <ShareForm
      label="" setLabel={set} scope={scope} setScope={set} branches="" setBranches={set}
      commitSha="" setCommitSha={set} permission={permission} setPermission={set}
      expiresInHours="" setExpiresInHours={set} maxUses="" setMaxUses={set}
      prefilledCommitSha={null} createError={null} isPublicRoom={isPublicRoom}
    />,
  );
  return screen.queryByRole("note")?.textContent;
};

describe("ShareForm", () => {
  afterEach(cleanup);

  it.each([["ROOM", "VIEW"], ["BRANCH", "WRITE"], ["COMMIT", "VIEW"]] as const)(
    "says what a limited link means in a public room (%s, %s)",
    (scope, permission) => expect(show(scope, permission)).toBe("modal.share.publicRoomNote"),
  );

  it("says nothing for a link without limits", () => expect(show("ROOM", "WRITE")).toBeUndefined());

  it("says nothing in a private room, where the limits apply", () => expect(show("ROOM", "VIEW", false)).toBeUndefined());
});
