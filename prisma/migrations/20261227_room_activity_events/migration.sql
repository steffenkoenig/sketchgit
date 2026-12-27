-- More kinds of entries in the activity log of a room. Additive: existing rows stay as they are.
ALTER TYPE "RoomEventType" ADD VALUE IF NOT EXISTS 'BRANCH_DELETE';
ALTER TYPE "RoomEventType" ADD VALUE IF NOT EXISTS 'VISIBILITY_CHANGE';
ALTER TYPE "RoomEventType" ADD VALUE IF NOT EXISTS 'ROLE_CHANGE';
