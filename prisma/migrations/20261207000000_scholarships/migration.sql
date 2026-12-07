-- CreateEnum
CREATE TYPE "ScholarshipStage" AS ENUM ('found', 'saved', 'preparing', 'applied', 'shortlisted', 'awarded', 'rejected', 'withdrawn', 'dismissed');

-- CreateTable
CREATE TABLE "ScholarshipProfile" (
    "userId" TEXT NOT NULL,
    "background" TEXT NOT NULL,
    "nationality" TEXT,
    "residence" TEXT,
    "levels" TEXT[],
    "fields" TEXT[],
    "studyCountries" TEXT[],
    "fullFundingOnly" BOOLEAN NOT NULL DEFAULT false,
    "discoverEnabled" BOOLEAN NOT NULL DEFAULT true,
    "discoverDay" TEXT,
    "discoverRuns" INTEGER NOT NULL DEFAULT 0,
    "lastDiscoveredAt" TIMESTAMP(3),
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ScholarshipProfile_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "Scholarship" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "url" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "provider" TEXT,
    "amount" TEXT,
    "funding" TEXT,
    "levels" TEXT[],
    "fields" TEXT[],
    "hostCountries" TEXT[],
    "eligibility" TEXT,
    "deadline" TIMESTAMP(3),
    "deadlineNote" TEXT,
    "summary" TEXT,
    "description" TEXT,
    "requirements" JSONB,
    "essayPrompts" TEXT[],
    "stage" "ScholarshipStage" NOT NULL DEFAULT 'found',
    "matchScore" INTEGER,
    "eligible" TEXT,
    "matchSummary" TEXT,
    "appliedAt" TIMESTAMP(3),
    "deadlineRemindedAt" TIMESTAMP(3),
    "notes" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Scholarship_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ScholarshipEssay" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "scholarshipId" TEXT,
    "kind" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "prompt" TEXT,
    "content" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ScholarshipEssay_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ScholarshipActivity" (
    "id" TEXT NOT NULL,
    "scholarshipId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "summary" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ScholarshipActivity_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Scholarship_userId_stage_idx" ON "Scholarship"("userId", "stage");

-- CreateIndex
CREATE INDEX "Scholarship_userId_deadline_idx" ON "Scholarship"("userId", "deadline");

-- CreateIndex
CREATE UNIQUE INDEX "Scholarship_userId_url_key" ON "Scholarship"("userId", "url");

-- CreateIndex
CREATE INDEX "ScholarshipEssay_userId_updatedAt_idx" ON "ScholarshipEssay"("userId", "updatedAt");

-- CreateIndex
CREATE INDEX "ScholarshipEssay_scholarshipId_idx" ON "ScholarshipEssay"("scholarshipId");

-- CreateIndex
CREATE INDEX "ScholarshipActivity_scholarshipId_createdAt_idx" ON "ScholarshipActivity"("scholarshipId", "createdAt");

-- AddForeignKey
ALTER TABLE "ScholarshipProfile" ADD CONSTRAINT "ScholarshipProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Scholarship" ADD CONSTRAINT "Scholarship_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScholarshipEssay" ADD CONSTRAINT "ScholarshipEssay_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScholarshipEssay" ADD CONSTRAINT "ScholarshipEssay_scholarshipId_fkey" FOREIGN KEY ("scholarshipId") REFERENCES "Scholarship"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ScholarshipActivity" ADD CONSTRAINT "ScholarshipActivity_scholarshipId_fkey" FOREIGN KEY ("scholarshipId") REFERENCES "Scholarship"("id") ON DELETE CASCADE ON UPDATE CASCADE;

