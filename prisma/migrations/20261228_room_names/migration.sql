-- A name people read, next to the address (`slug`).
ALTER TABLE "Room" ADD COLUMN "name" TEXT;

-- Addresses of deleted rooms, so that an open tab or a queued change does not create them again.
CREATE TABLE "DeletedRoom" (
    "id" TEXT NOT NULL,
    "deletedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DeletedRoom_pkey" PRIMARY KEY ("id")
);
