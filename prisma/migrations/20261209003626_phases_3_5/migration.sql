-- CreateTable
CREATE TABLE "FinancialPeriod" (
    "companyCode" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "periodEnd" DATETIME NOT NULL,
    "netIncome" REAL,
    "ebit" REAL,
    "da" REAL,
    "equity" REAL,
    "grossDebt" REAL,
    "cash" REAL,
    "statement" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "fetchedAt" DATETIME NOT NULL,

    PRIMARY KEY ("companyCode", "kind", "periodEnd"),
    CONSTRAINT "FinancialPeriod_companyCode_fkey" FOREIGN KEY ("companyCode") REFERENCES "Company" ("code") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Transaction" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "date" DATETIME NOT NULL,
    "ticker" TEXT NOT NULL,
    "side" TEXT NOT NULL DEFAULT 'COMPRA',
    "quantity" REAL NOT NULL,
    "price" REAL NOT NULL,
    "fees" REAL NOT NULL DEFAULT 0,
    "note" TEXT NOT NULL DEFAULT '',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "Setting" (
    "key" TEXT NOT NULL PRIMARY KEY,
    "value" TEXT NOT NULL
);

-- CreateTable
CREATE TABLE "Alert" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "ticker" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "date" DATETIME NOT NULL,
    "price" REAL NOT NULL,
    "ceiling" REAL NOT NULL,
    "profile" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "read" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Company" (
    "code" TEXT NOT NULL PRIMARY KEY,
    "codeCvm" TEXT,
    "name" TEXT NOT NULL,
    "tradingName" TEXT NOT NULL,
    "cnpj" TEXT,
    "b3Sector" TEXT,
    "sector" TEXT,
    "sectorManual" TEXT,
    "source" TEXT NOT NULL,
    "fetchedAt" DATETIME NOT NULL,
    "dividendsFetchedAt" DATETIME,
    "dividendsSource" TEXT,
    "sharesOn" REAL,
    "sharesPn" REAL,
    "financialFormat" BOOLEAN NOT NULL DEFAULT false
);
INSERT INTO "new_Company" ("b3Sector", "cnpj", "code", "codeCvm", "dividendsFetchedAt", "dividendsSource", "fetchedAt", "name", "sector", "sectorManual", "source", "tradingName") SELECT "b3Sector", "cnpj", "code", "codeCvm", "dividendsFetchedAt", "dividendsSource", "fetchedAt", "name", "sector", "sectorManual", "source", "tradingName" FROM "Company";
DROP TABLE "Company";
ALTER TABLE "new_Company" RENAME TO "Company";
CREATE TABLE "new_MetricSnapshot" (
    "ticker" TEXT NOT NULL,
    "profileId" INTEGER NOT NULL,
    "price" REAL,
    "priceDate" DATETIME,
    "avgVolume" REAL,
    "dividends12m" REAL,
    "dy12m" REAL,
    "avgDividendN" REAL,
    "dyAvgN" REAL,
    "ceilingPrice" REAL,
    "margin" REAL,
    "signal" TEXT,
    "minYieldUsed" REAL NOT NULL,
    "yearsWithData" INTEGER NOT NULL DEFAULT 0,
    "extraordinaryCount" INTEGER NOT NULL DEFAULT 0,
    "marketCap" REAL,
    "pl" REAL,
    "pvp" REAL,
    "roe" REAL,
    "payout" REAL,
    "netDebtEbitda" REAL,
    "netDebtEquity" REAL,
    "earningsCagr5" REAL,
    "financialsRef" DATETIME,
    "yearsPaid10" INTEGER,
    "cutYear" INTEGER,
    "regularity" TEXT,
    "score" REAL,
    "scoreBreakdown" TEXT NOT NULL DEFAULT '[]',
    "warnings" TEXT NOT NULL DEFAULT '[]',
    "provenance" TEXT NOT NULL DEFAULT '{}',
    "computedAt" DATETIME NOT NULL,

    PRIMARY KEY ("ticker", "profileId"),
    CONSTRAINT "MetricSnapshot_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "StrategyProfile" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_MetricSnapshot" ("avgDividendN", "avgVolume", "ceilingPrice", "computedAt", "dividends12m", "dy12m", "dyAvgN", "extraordinaryCount", "margin", "minYieldUsed", "price", "priceDate", "profileId", "provenance", "signal", "ticker", "warnings", "yearsWithData") SELECT "avgDividendN", "avgVolume", "ceilingPrice", "computedAt", "dividends12m", "dy12m", "dyAvgN", "extraordinaryCount", "margin", "minYieldUsed", "price", "priceDate", "profileId", "provenance", "signal", "ticker", "warnings", "yearsWithData" FROM "MetricSnapshot";
DROP TABLE "MetricSnapshot";
ALTER TABLE "new_MetricSnapshot" RENAME TO "MetricSnapshot";
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "Transaction_ticker_date_idx" ON "Transaction"("ticker", "date");

-- CreateIndex
CREATE UNIQUE INDEX "Alert_ticker_kind_date_profile_key" ON "Alert"("ticker", "kind", "date", "profile");
