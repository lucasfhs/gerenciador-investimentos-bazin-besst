-- CreateTable
CREATE TABLE "PortfolioItem" (
    "ticker" TEXT NOT NULL PRIMARY KEY,
    "list" TEXT NOT NULL,
    "sector" TEXT NOT NULL,
    "thesis" TEXT NOT NULL DEFAULT '',
    "manualWeight" REAL,
    "addedAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "SectorTarget" (
    "sector" TEXT NOT NULL PRIMARY KEY,
    "weight" REAL NOT NULL,
    "splitMode" TEXT NOT NULL DEFAULT 'EQUAL'
);
