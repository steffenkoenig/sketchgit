-- One pending 2FA code per e-mail address, with a counter that limits how often it can be guessed.
-- Codes live for 10 minutes, so dropping the pending ones only means a new code has to be requested.
DELETE FROM "TwoFactorToken";

DROP INDEX "TwoFactorToken_identifier_token_key";

ALTER TABLE "TwoFactorToken"
  ADD COLUMN "attempts" INTEGER NOT NULL DEFAULT 0,
  ADD CONSTRAINT "TwoFactorToken_pkey" PRIMARY KEY ("identifier");
