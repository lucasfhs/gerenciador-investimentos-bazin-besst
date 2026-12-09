-- CreateTable
CREATE TABLE "Company" (
    "code" TEXT NOT NULL PRIMARY KEY,
    "codeCvm" TEXT,
    "name" TEXT NOT NULL,
    "tradingName" TEXT NOT NULL,
    "cnpj" TEXT,
    "b3Sector" TEXT,
    "sector" TEXT,
    "sectorManual" TEXT,
    "source" TEXT NOT NULL,
    "fetchedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "Asset" (
    "ticker" TEXT NOT NULL PRIMARY KEY,
    "companyCode" TEXT NOT NULL,
    "isin" TEXT,
    "especi" TEXT NOT NULL,
    "shortName" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "lastQuoteDate" DATETIME,
    CONSTRAINT "Asset_companyCode_fkey" FOREIGN KEY ("companyCode") REFERENCES "Company" ("code") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Quote" (
    "ticker" TEXT NOT NULL,
    "date" DATETIME NOT NULL,
    "open" REAL NOT NULL,
    "high" REAL NOT NULL,
    "low" REAL NOT NULL,
    "close" REAL NOT NULL,
    "volume" REAL NOT NULL,
    "trades" INTEGER NOT NULL,
    "source" TEXT NOT NULL,
    "fetchedAt" DATETIME NOT NULL,

    PRIMARY KEY ("ticker", "date"),
    CONSTRAINT "Quote_ticker_fkey" FOREIGN KEY ("ticker") REFERENCES "Asset" ("ticker") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Dividend" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "ticker" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "comDate" DATETIME NOT NULL,
    "approvedOn" DATETIME,
    "paymentDate" DATETIME,
    "value" REAL NOT NULL,
    "relatedTo" TEXT,
    "extraordinaryManual" BOOLEAN,
    "source" TEXT NOT NULL,
    "fetchedAt" DATETIME NOT NULL,
    CONSTRAINT "Dividend_ticker_fkey" FOREIGN KEY ("ticker") REFERENCES "Asset" ("ticker") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Split" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "ticker" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "comDate" DATETIME NOT NULL,
    "multiplier" REAL NOT NULL,
    "source" TEXT NOT NULL,
    "fetchedAt" DATETIME NOT NULL,
    CONSTRAINT "Split_ticker_fkey" FOREIGN KEY ("ticker") REFERENCES "Asset" ("ticker") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "StrategyProfile" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "name" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT false,
    "minYield" REAL NOT NULL,
    "sectorYields" TEXT NOT NULL DEFAULT '{}',
    "years" INTEGER NOT NULL DEFAULT 5,
    "excludeExtraordinary" BOOLEAN NOT NULL DEFAULT true,
    "extraordinaryFactor" REAL NOT NULL DEFAULT 3,
    "nearThreshold" REAL NOT NULL DEFAULT 0.05,
    "perennialSectors" TEXT NOT NULL DEFAULT '[]',
    "scoreWeights" TEXT NOT NULL DEFAULT '{}'
);

-- CreateTable
CREATE TABLE "MetricSnapshot" (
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
    "warnings" TEXT NOT NULL DEFAULT '[]',
    "provenance" TEXT NOT NULL DEFAULT '{}',
    "computedAt" DATETIME NOT NULL,

    PRIMARY KEY ("ticker", "profileId"),
    CONSTRAINT "MetricSnapshot_profileId_fkey" FOREIGN KEY ("profileId") REFERENCES "StrategyProfile" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "IngestRun" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "job" TEXT NOT NULL,
    "step" TEXT NOT NULL,
    "startedAt" DATETIME NOT NULL,
    "finishedAt" DATETIME,
    "status" TEXT NOT NULL,
    "details" TEXT NOT NULL DEFAULT '{}'
);

-- CreateIndex
CREATE INDEX "Asset_companyCode_idx" ON "Asset"("companyCode");

-- CreateIndex
CREATE INDEX "Quote_date_idx" ON "Quote"("date");

-- CreateIndex
CREATE INDEX "Dividend_ticker_comDate_idx" ON "Dividend"("ticker", "comDate");

-- CreateIndex
CREATE UNIQUE INDEX "Dividend_ticker_type_comDate_value_key" ON "Dividend"("ticker", "type", "comDate", "value");

-- CreateIndex
CREATE UNIQUE INDEX "Split_ticker_kind_comDate_key" ON "Split"("ticker", "kind", "comDate");

-- CreateIndex
CREATE UNIQUE INDEX "StrategyProfile_name_key" ON "StrategyProfile"("name");
