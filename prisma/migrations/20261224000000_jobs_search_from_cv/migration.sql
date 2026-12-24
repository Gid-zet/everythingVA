-- AlterTable
ALTER TABLE "JobProfile" ADD COLUMN     "alertEmailsRead" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "cvReadAt" TIMESTAMP(3),
ADD COLUMN     "cvRoles" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "cvSkills" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "discoverFromAlerts" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "discoverFromCv" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "discoverFromPosts" BOOLEAN NOT NULL DEFAULT true;
