-- CreateEnum
CREATE TYPE "GoalStatus" AS ENUM ('DRAFT', 'SUBMITTED', 'APPROVED', 'REVISION_REQUESTED');

-- DropForeignKey
ALTER TABLE "EmployeeGoal" DROP CONSTRAINT "EmployeeGoal_employeeId_fkey";

-- DropForeignKey
ALTER TABLE "EmployeeGoal" DROP CONSTRAINT "EmployeeGoal_periodId_fkey";

-- AlterTable
ALTER TABLE "AppraisalPeriod" ADD COLUMN     "goalDeadline" TIMESTAMP(3);

-- DropTable
DROP TABLE "EmployeeGoal";

-- CreateTable
CREATE TABLE "EmployeeGoals" (
    "id" SERIAL NOT NULL,
    "employeeId" INTEGER NOT NULL,
    "periodId" INTEGER NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "description" TEXT,
    "expectedOutput" TEXT NOT NULL,
    "weight" DECIMAL(5,2) NOT NULL,
    "dueDate" TIMESTAMP(3) NOT NULL,
    "status" "GoalStatus" NOT NULL DEFAULT 'DRAFT',
    "reviewNote" TEXT,
    "reviewedById" INTEGER,
    "reviewedAt" TIMESTAMP(3),
    "submittedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "EmployeeGoals_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "EmployeeGoals_employeeId_periodId_idx" ON "EmployeeGoals"("employeeId", "periodId");

-- AddForeignKey
ALTER TABLE "EmployeeGoals" ADD CONSTRAINT "EmployeeGoals_employeeId_fkey" FOREIGN KEY ("employeeId") REFERENCES "Employee"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeGoals" ADD CONSTRAINT "EmployeeGoals_periodId_fkey" FOREIGN KEY ("periodId") REFERENCES "AppraisalPeriod"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "EmployeeGoals" ADD CONSTRAINT "EmployeeGoals_reviewedById_fkey" FOREIGN KEY ("reviewedById") REFERENCES "Employee"("id") ON DELETE SET NULL ON UPDATE CASCADE;
