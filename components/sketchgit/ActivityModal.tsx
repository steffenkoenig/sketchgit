"use client";
/**
 * ActivityModal – who did what in a room and when, newest first (GET /api/rooms/[roomId]/events).
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import { closeModal, openModal } from "@/lib/sketchgit/ui/modals";

const MODAL_ID = "activityModal";
const PAGE_SIZE = 30;

export interface ActivityEvent {
  id: string;
  eventType: string;
  actorName: string | null;
  payload: {
    branch?: string;
    message?: string;
    displayName?: string;
    isPublic?: boolean;
    role?: string;
    memberName?: string | null;
  };
  createdAt: string;
}

/** The events loaded so far. A room that nobody has saved anything in yet has none. */
function useActivity(roomId: string | null) {
  const [events, setEvents] = useState<ActivityEvent[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  // Answers that arrive after the dialog was closed or opened again are dropped.
  const generation = useRef(0);

  const load = useCallback(async (after: string | null) => {
    if (!roomId) return;
    const mine = generation.current;
    setIsLoading(true);
    setErrorCode(null);
    const query = `take=${PAGE_SIZE}${after ? `&cursor=${encodeURIComponent(after)}` : ""}`;
    const res = await fetch(`/api/rooms/${encodeURIComponent(roomId)}/events?${query}`).catch(() => null);
    const body = (await res?.json().catch(() => null)) as
      | { events?: ActivityEvent[]; nextCursor?: string | null; code?: string }
      | null
      | undefined;
    if (mine !== generation.current) return;
    setIsLoading(false);
    if (res?.ok && body?.events) {
      const older = body.events;
      setEvents((before) => (after ? [...before, ...older] : older));
      setCursor(body.nextCursor ?? null);
    } else if (res?.status !== 404) {
      setErrorCode(body?.code ?? "INTERNAL_ERROR");
    }
  }, [roomId]);

  useEffect(() => {
    generation.current += 1;
    setEvents([]);
    setCursor(null);
    void load(null);
  }, [load]);

  return { events, cursor, isLoading, errorCode, load };
}

function useDescription(): (event: ActivityEvent) => string {
  const t = useTranslations("modal.activity");
  return ({ eventType, actorName, payload }) => {
    const values = {
      name: actorName || payload.displayName || t("someone"),
      branch: payload.branch ?? "",
      member: payload.memberName || t("formerMember"),
      role: payload.role ?? "",
    };
    const kind = eventType === "VISIBILITY_CHANGE" ? (payload.isPublic ? "MADE_PUBLIC" : "MADE_PRIVATE") : eventType;
    const key = `event.${kind}` as Parameters<typeof t>[0];
    return t.has(key) ? t(key, values) : t("event.OTHER", values);
  };
}

function Entry({ event }: { event: ActivityEvent }) {
  const format = useFormatter();
  const describe = useDescription();
  const date = new Date(event.createdAt);
  const exact = format.dateTime(date, { dateStyle: "medium", timeStyle: "medium" });
  return (
    <li>
      {describe(event)}
      {event.eventType === "COMMIT" && event.payload.message && <span>{event.payload.message}</span>}
      <time dateTime={event.createdAt} title={exact}>
        {format.relativeTime(date, new Date())}
        <span className="sr-only"> ({exact})</span>
      </time>
    </li>
  );
}

export function ActivityModal({ roomId, onClose }: { roomId: string | null; onClose: () => void }) {
  const t = useTranslations();
  const isOpen = roomId !== null;
  const { events, cursor, isLoading, errorCode, load } = useActivity(roomId);
  const list = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (isOpen) openModal(MODAL_ID, onClose);
    else closeModal(MODAL_ID);
  }, [isOpen, onClose]);

  // The button that asked for more may disappear, and with it the focus and the Escape key.
  const loadFurther = (after: string | null) => {
    list.current?.focus();
    void load(after);
  };
  const isEmpty = !isLoading && !errorCode && events.length === 0;

  return (
    <div
      className={`overlay${isOpen ? " open" : ""}`}
      id={MODAL_ID}
      role="dialog"
      aria-modal="true"
      aria-labelledby="activityModalTitle"
    >
      <div className="modal activity">
        <h2 id="activityModalTitle">{t("modal.activity.title")}</h2>
        <div ref={list} className="activity-scroll" tabIndex={0} role="region" aria-label={t("modal.activity.list")}>
          {events.length > 0 && (
            <ul>
              {events.map((event) => <Entry key={event.id} event={event} />)}
            </ul>
          )}
          {isLoading && <p role="status">{t("modal.activity.loading")}</p>}
          {isEmpty && <p role="status">{t("modal.activity.empty")}</p>}
          {errorCode && (
            <p role="alert" className="auth-error">{t(`errors.${errorCode}` as Parameters<typeof t>[0])}</p>
          )}
        </div>
        <div className="modal-actions">
          {errorCode && (
            <button className="mbtn" onClick={() => loadFurther(cursor)}>{t("modal.activity.retry")}</button>
          )}
          {!errorCode && !isLoading && cursor && (
            <button className="mbtn" onClick={() => loadFurther(cursor)}>{t("modal.activity.loadMore")}</button>
          )}
          <div style={{ flex: 1 }} aria-hidden="true" />
          <button className="mbtn" onClick={onClose}>{t("modal.activity.close")}</button>
        </div>
      </div>
    </div>
  );
}
