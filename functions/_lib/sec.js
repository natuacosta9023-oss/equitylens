const SEC_HEADERS = {
  "User-Agent": "EquityLens/1.0 nehuamaya@gmail.com",
  Accept: "application/json",
};

const FACTS_URL = "https://data.sec.gov/api/xbrl/companyfacts/CIK";

async function secJson(url, ttl = 3600) {
  const response = await fetch(url, {
    headers: SEC_HEADERS,
    cf: { cacheTtl: ttl, cacheEverything: true },
  });

  if (!response.ok) {
    const error = new Error(`SEC HTTP ${response.status}`);
    error.status = response.status;
    throw error;
  }

  return response.json();
}

export async function searchCompanies(query) {
  const response = await fetch(
    "https://equitylens-86h.pages.dev/company_tickers.json"
  );

  if (!response.ok) {
    throw new Error("No se pudo cargar el catálogo de empresas.");
  }

  const raw = await response.json();
  const rows = Array.isArray(raw) ? raw : Object.values(raw);
  const q = query.trim().toUpperCase();

  const exact = rows.filter(
    (item) => item.ticker.toUpperCase() === q
  );

  const tickerMatches = rows.filter(
    (item) =>
      item.ticker.toUpperCase().startsWith(q) &&
      item.ticker.toUpperCase() !== q
  );

  const nameMatches = rows.filter(
    (item) =>
      item.title.toUpperCase().includes(q) &&
      !item.ticker.toUpperCase().startsWith(q)
  );

  return [...exact, ...tickerMatches, ...nameMatches]
    .slice(0, 8)
    .map((item) => ({
      cik: Number(item.cik_str),
      ticker: item.ticker,
      name: item.title,
    }));
}

function annualFacts(facts, tags) {
  const gaap = facts.facts?.["us-gaap"] ?? {};

  for (const tag of tags) {
    const entries = gaap[tag]?.units?.USD;
    if (!entries?.length) continue;

    const valid = entries.filter((entry) => {
      if (entry.form !== "10-K" || !entry.end || !entry.start) return false;
      const days =
        (Date.parse(entry.end) - Date.parse(entry.start)) / 86400000;

      return days >= 330 && days <= 400 && (!entry.fp || entry.fp === "FY");
    });

    const latestByEnd = new Map();

    for (const entry of valid) {
      const current = latestByEnd.get(entry.end);

      if (!current || (entry.filed ?? "") > (current.filed ?? "")) {
        latestByEnd.set(entry.end, entry);
      }
    }

    const result = [...latestByEnd.values()]
      .sort((a, b) => a.end.localeCompare(b.end))
      .slice(-5);

    if (result.length) {
      return result.map((entry) => ({
        year: entry.end.slice(0, 4),
        end: entry.end,
        value: entry.val,
      }));
    }
  }

  return [];
}

function instantFact(facts, tags, asOf) {
  const gaap = facts.facts?.["us-gaap"] ?? {};

  for (const tag of tags) {
    const entries = gaap[tag]?.units?.USD;
    if (!entries?.length) continue;

    const valid = entries.filter(
      (entry) =>
        entry.form === "10-K" &&
        entry.end &&
        !entry.start &&
        entry.end <= asOf
    );

    valid.sort(
      (a, b) =>
        b.end.localeCompare(a.end) ||
        (b.filed ?? "").localeCompare(a.filed ?? "")
    );

    if (valid.length) {
      return { value: valid[0].val, end: valid[0].end };
    }
  }

  return null;
}

export function buildReport(facts, cik) {
  const revenue = annualFacts(facts, [
    "RevenueFromContractWithCustomerExcludingAssessedTax",
    "Revenues",
    "SalesRevenueNet",
  ]);

  const operating = annualFacts(facts, ["OperatingIncomeLoss"]);
  const net = annualFacts(facts, ["NetIncomeLoss"]);

  const latestRevenue = revenue.at(-1)?.value ?? null;
  const priorRevenue = revenue.at(-2)?.value ?? null;
  const latestOperating = operating.at(-1)?.value ?? null;
  const latestNet = net.at(-1)?.value ?? null;

  const period =
    revenue.at(-1)?.end ??
    operating.at(-1)?.end ??
    net.at(-1)?.end ??
    new Date().toISOString().slice(0, 10);

  const assets = instantFact(facts, ["Assets"], period);
  const liabilities = instantFact(facts, ["Liabilities"], period);

  const cash = instantFact(
    facts,
    [
      "CashAndCashEquivalentsAtCarryingValue",
      "CashCashEquivalentsRestrictedCashAndCashEquivalents",
    ],
    period
  );

  const longDebt = instantFact(
    facts,
    ["LongTermDebtNoncurrent", "LongTermDebt"],
    period
  );

  const currentDebt = instantFact(
    facts,
    ["LongTermDebtCurrent", "ShortTermBorrowings"],
    period
  );

  const debt =
    longDebt || currentDebt
      ? (longDebt?.value ?? 0) + (currentDebt?.value ?? 0)
      : null;

  return {
    cik,
    company: facts.entityName || "Empresa",
    period,
    metrics: {
      revenue: latestRevenue,
      revenueGrowth:
        latestRevenue != null && priorRevenue != null && priorRevenue !== 0
          ? (latestRevenue - priorRevenue) / Math.abs(priorRevenue)
          : null,
      operatingIncome: latestOperating,
      operatingMargin:
        latestOperating != null && latestRevenue
          ? latestOperating / latestRevenue
          : null,
      netIncome: latestNet,
      netMargin:
        latestNet != null && latestRevenue
          ? latestNet / latestRevenue
          : null,
      assets: assets?.value ?? null,
      liabilities: liabilities?.value ?? null,
      cash: cash?.value ?? null,
      debt,
      debtToAssets:
        assets?.value && debt != null ? debt / assets.value : null,
    },
    revenueHistory: revenue,
    sources: {
      companyFacts: `${FACTS_URL}${String(cik).padStart(10, "0")}.json`,
      filings: `https://www.sec.gov/edgar/browse/?CIK=${cik}`,
    },
    methodology:
      "Cifras anuales de formularios 10-K. Los ratios son cálculos propios sobre cifras reportadas. Los datos faltantes no se estiman.",
  };
}

export async function companyReport(cik) {
  const url = `${FACTS_URL}${String(cik).padStart(10, "0")}.json`;
  const facts = await secJson(url, 3600);
  return buildReport(facts, cik);
                                           }
