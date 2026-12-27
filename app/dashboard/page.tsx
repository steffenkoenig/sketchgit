/**
 * /dashboard – User's drawing collection.
 *
 * Server component: requires authentication (enforced by middleware.ts).
 * Displays all rooms the signed-in user owns or has been added to.
 */
import { auth } from "@/lib/auth";
import { redirect } from "next/navigation";
import { getUserRooms, getUserSubscriptions, type RoomSummary } from "@/lib/db/roomRepository";
import { useTranslations } from "next-intl";
import { userHasPassword, getTwoFactorStatus } from "@/lib/db/userRepository";
import { getAuthSession } from "@/lib/authTypes";
import { NEW_DRAWING_URL } from "@/lib/sketchgit/newDrawing";
import { SignOutButton } from "@/components/auth/SignOutButton";
import { DeleteAccountButton } from "@/components/auth/DeleteAccountButton";
import { RoomCard } from "@/components/dashboard/RoomCard";
import { SubscriptionsList } from "@/components/dashboard/SubscriptionsList";
import { TwoFactorSettings } from "@/components/dashboard/TwoFactorSettings";

export default async function DashboardPage() {
  const session = await auth();
  const authSession = getAuthSession(session);

  // Double-check auth (proxy.ts handles the redirect, but keep this as a guard)
  if (!authSession) {
    redirect("/auth/signin");
  }

  const userId = authSession.user.id;
  const rooms = await getUserRooms(userId);
  const now = new Date();

  // P041: Check if the user has a credentials password to conditionally require
  // password re-entry in the delete confirmation dialog.
  const hasPassword = await userHasPassword(userId);

  const is2faEnabled = await getTwoFactorStatus(userId);

  // P094 – room activity email subscriptions
  const subscriptions = await getUserSubscriptions(userId);

  return (
    <div className="min-h-screen bg-[#0a0a0f] text-white">
      <DashboardHeader
        userName={authSession.user.name ?? authSession.user.email}
        hasPassword={hasPassword}
      />

      <main className="max-w-4xl mx-auto px-6 py-10">
        <DashboardTitle rooms={rooms} />

        {rooms.length === 0 ? (
          <EmptyRoomsState />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {rooms.map((room) => (
              <RoomCard key={room.id} room={room} now={now} />
            ))}
          </div>
        )}
      </main>

      <SubscriptionsList
        initialSubscriptions={subscriptions.map((s) => ({
          id: s.id,
          roomId: s.roomId,
          roomSlug: s.roomSlug,
          roomName: s.roomName,
          frequency: s.frequency,
        }))}
      />

      <div className="max-w-4xl mx-auto px-6 pb-10">
        <TwoFactorSettings initialEnabled={is2faEnabled} />
      </div>
    </div>
  );
}

function DashboardHeader({ userName, hasPassword }: { userName: string | null | undefined, hasPassword: boolean }) {
  const t = useTranslations("dashboard");
  return (
    <header className="border-b border-slate-800 px-4 sm:px-6 py-4 flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        <a href="/" className="text-slate-400 hover:text-white text-sm flex items-center gap-1 whitespace-nowrap">
          ← {t("canvas")}
        </a>
        <span className="text-slate-700" aria-hidden="true">|</span>
        <div className="flex items-center gap-2">
          <span className="text-lg" aria-hidden="true">⌥</span>
          <span className="font-semibold">{t("title")}</span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <span className="text-sm text-slate-400 break-all">{userName}</span>
        <SignOutButton />
        <DeleteAccountButton hasPassword={hasPassword} />
      </div>
    </header>
  );
}

function EmptyRoomsState() {
  const t = useTranslations("dashboard");
  return (
    <div className="text-center py-24 px-4 border border-dashed border-slate-800 rounded-xl">
      <div className="text-4xl mb-4" aria-hidden="true">🎨</div>
      <p className="text-slate-400 mb-4">{t("empty")}</p>
      <NewDrawingLink />
    </div>
  );
}

function NewDrawingLink() {
  const t = useTranslations("dashboard");
  return (
    <a
      href={NEW_DRAWING_URL}
      className="inline-block px-4 py-3 rounded-lg bg-violet-600 hover:bg-violet-500 text-white text-sm font-medium transition-colors"
    >
      + {t("newDrawing")}
    </a>
  );
}

function DashboardTitle({ rooms }: { rooms: RoomSummary[] }) {
  const t = useTranslations("dashboard");
  return (
    <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
      <div>
        <h1 className="text-2xl font-bold">{t("title")}</h1>
        {rooms.length > 0 && <p className="text-slate-400 text-sm mt-1">{t("count", { count: rooms.length })}</p>}
      </div>
      {/* The empty state has the button of its own. */}
      {rooms.length > 0 && <NewDrawingLink />}
    </div>
  );
}
