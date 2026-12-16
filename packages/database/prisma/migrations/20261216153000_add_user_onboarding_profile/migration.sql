-- AlterTable
ALTER TABLE "User" ADD COLUMN     "onboardingCompleted" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "profileData" JSONB;

-- Mark existing users who already uploaded a resume as having completed onboarding
UPDATE "User"
SET "onboardingCompleted" = true
WHERE EXISTS (
  SELECT 1 FROM "Resume" WHERE "Resume"."userId" = "User"."id"
);
