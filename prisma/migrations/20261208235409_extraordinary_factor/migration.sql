-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_StrategyProfile" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT false,
    "minYield" REAL NOT NULL,
    "sectorYields" TEXT NOT NULL DEFAULT '{}',
    "years" INTEGER NOT NULL DEFAULT 5,
    "excludeExtraordinary" BOOLEAN NOT NULL DEFAULT true,
    "extraordinaryFactor" REAL NOT NULL DEFAULT 1.5,
    "nearThreshold" REAL NOT NULL DEFAULT 0.05,
    "perennialSectors" TEXT NOT NULL DEFAULT '[]',
    "scoreWeights" TEXT NOT NULL DEFAULT '{}'
);
INSERT INTO "new_StrategyProfile" ("active", "excludeExtraordinary", "extraordinaryFactor", "id", "minYield", "name", "nearThreshold", "perennialSectors", "scoreWeights", "sectorYields", "years") SELECT "active", "excludeExtraordinary", "extraordinaryFactor", "id", "minYield", "name", "nearThreshold", "perennialSectors", "scoreWeights", "sectorYields", "years" FROM "StrategyProfile";
DROP TABLE "StrategyProfile";
ALTER TABLE "new_StrategyProfile" RENAME TO "StrategyProfile";
CREATE UNIQUE INDEX "StrategyProfile_name_key" ON "StrategyProfile"("name");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;
