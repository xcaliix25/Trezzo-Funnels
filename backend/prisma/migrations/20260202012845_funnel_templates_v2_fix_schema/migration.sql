-- CreateEnum
CREATE TYPE "FunnelTemplateDifficulty" AS ENUM ('NOVICE', 'MEDIUM', 'EXPERT');

-- CreateTable
CREATE TABLE "FunnelTemplate" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "difficulty" "FunnelTemplateDifficulty" NOT NULL DEFAULT 'NOVICE',
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "isPublic" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "publishedVersionId" TEXT,
    "publishedAt" TIMESTAMP(3),

    CONSTRAINT "FunnelTemplate_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FunnelTemplateVersion" (
    "id" TEXT NOT NULL,
    "templateId" TEXT NOT NULL,
    "version" INTEGER NOT NULL,
    "definition" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "FunnelTemplateVersion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "FunnelTemplate_slug_key" ON "FunnelTemplate"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "FunnelTemplate_publishedVersionId_key" ON "FunnelTemplate"("publishedVersionId");

-- CreateIndex
CREATE INDEX "FunnelTemplate_difficulty_idx" ON "FunnelTemplate"("difficulty");

-- CreateIndex
CREATE INDEX "FunnelTemplate_publishedAt_idx" ON "FunnelTemplate"("publishedAt");

-- CreateIndex
CREATE INDEX "FunnelTemplateVersion_templateId_idx" ON "FunnelTemplateVersion"("templateId");

-- CreateIndex
CREATE UNIQUE INDEX "FunnelTemplateVersion_templateId_version_key" ON "FunnelTemplateVersion"("templateId", "version");

-- AddForeignKey
ALTER TABLE "FunnelTemplate" ADD CONSTRAINT "FunnelTemplate_publishedVersionId_fkey" FOREIGN KEY ("publishedVersionId") REFERENCES "FunnelTemplateVersion"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "FunnelTemplateVersion" ADD CONSTRAINT "FunnelTemplateVersion_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "FunnelTemplate"("id") ON DELETE CASCADE ON UPDATE CASCADE;
