/*
  Warnings:

  - You are about to drop the column `salaryFrom` on the `Vacancy` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "Vacancy" DROP COLUMN "salaryFrom",
ADD COLUMN     "salaryPeriod" TEXT,
ADD COLUMN     "ssalaryFrom" INTEGER;
