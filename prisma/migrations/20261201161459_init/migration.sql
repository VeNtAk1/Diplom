-- CreateTable
CREATE TABLE "Vacancy" (
    "id" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "externalId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "company" TEXT,
    "city" TEXT,
    "salaryFrom" INTEGER,
    "salaryTo" INTEGER,
    "currency" TEXT,
    "experience" TEXT,
    "employment" TEXT,
    "schedule" TEXT,
    "description" TEXT,
    "originalUrl" TEXT NOT NULL,
    "publishedAt" TIMESTAMP(3),
    "fetchedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'active',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Vacancy_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "VacancyAnalysis" (
    "id" TEXT NOT NULL,
    "vacancyId" TEXT NOT NULL,
    "level" TEXT,
    "category" TEXT,
    "skills" JSONB,
    "requirements" JSONB,
    "summary" TEXT,
    "analyzedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "model" TEXT,

    CONSTRAINT "VacancyAnalysis_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Vacancy_city_idx" ON "Vacancy"("city");

-- CreateIndex
CREATE INDEX "Vacancy_title_idx" ON "Vacancy"("title");

-- CreateIndex
CREATE INDEX "Vacancy_status_idx" ON "Vacancy"("status");

-- CreateIndex
CREATE UNIQUE INDEX "Vacancy_source_externalId_key" ON "Vacancy"("source", "externalId");

-- CreateIndex
CREATE UNIQUE INDEX "VacancyAnalysis_vacancyId_key" ON "VacancyAnalysis"("vacancyId");

-- AddForeignKey
ALTER TABLE "VacancyAnalysis" ADD CONSTRAINT "VacancyAnalysis_vacancyId_fkey" FOREIGN KEY ("vacancyId") REFERENCES "Vacancy"("id") ON DELETE CASCADE ON UPDATE CASCADE;
