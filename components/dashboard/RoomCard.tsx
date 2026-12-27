import { useFormatter, useTranslations } from "next-intl";
import type { RoomSummary } from "@/lib/db/roomRepository";
import { drawingTitle } from "./drawingTitle";
import { RemoveRoomButton } from "./RemoveRoomButton";
import { RenameRoomButton } from "./RenameRoomButton";

const ROLE_STYLES: Record<RoomSummary["role"], string> = {
  OWNER: "bg-violet-900/50 text-violet-300",
  EDITOR: "bg-blue-900/50 text-blue-300",
  COMMITTER: "bg-emerald-900/50 text-emerald-300",
  VIEWER: "bg-slate-800 text-slate-300",
};

export function RoomCard({ room, now }: { room: RoomSummary; now: Date }) {
  const t = useTranslations("dashboard");
  const format = useFormatter();
  const title = drawingTitle(room, (date) => t("untitled", { date: format.dateTime(date, { dateStyle: "medium" }) }));
  const isOwner = room.role === "OWNER";

  return (
    <article className="bg-[#12121a] border border-slate-800 hover:border-violet-700 rounded-xl p-5 transition-colors">
      <a href={`/?room=${encodeURIComponent(room.slug ?? room.id)}`} className="block">
        <div className="flex items-start justify-between gap-2 mb-3">
          <div className="min-w-0">
            <h2 className="font-medium text-sm break-words">{title}</h2>
            {room.name && room.slug && <p className="text-[11px] text-slate-400 break-all">{room.slug}</p>}
          </div>
          <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium shrink-0 ${ROLE_STYLES[room.role]}`}>
            {t(`roles.${room.role}`)}
          </span>
        </div>

        <div className="text-xs text-slate-400 space-y-1">
          <div className="flex justify-between gap-2">
            <span>{t("commits", { count: room.commitCount })}</span>
            <span>{room.isPublic ? t("public") : t("private")}</span>
          </div>
          <div>{t("updated", { when: format.relativeTime(room.updatedAt, now) })}</div>
        </div>
      </a>

      <div className="flex flex-wrap items-center gap-x-4 mt-2">
        {isOwner && <RenameRoomButton roomId={room.id} currentName={room.name} title={title} />}
        <RemoveRoomButton
          roomId={room.id}
          slug={room.slug}
          title={title}
          action={isOwner ? "delete" : "leave"}
          memberCount={room.memberCount}
        />
      </div>
    </article>
  );
}
