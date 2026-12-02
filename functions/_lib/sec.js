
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

function validAnnualEntries(facts, tag) {
  const entries = facts.facts?.["us-gaap"]?.[tag]?.units?.USD ?? [];

  return entries.filter((entry) => {
    if (
      entry.form !== "10-K" ||
      !entry.end ||
      !entry.start ||
      (entry.fp && entry.fp !== "FY")
    ) {
      return false;
    }

    const days =
      (Date.parse(entry.end) - Date.parse(entry.start)) / 86400000;

    return days >= 330 && days <= 400;
  });
}

function annualFacts(facts, tags, targetEnd = null) {
  const candidates = tags
    .map((tag, index) => {
      const entries = validAnnualEntries(facts, tag).filter(
        (entry) => !targetEnd || entry.end === targetEnd
      );

      const latestEnd = entries.reduce(
        (latest, entry) =>
          !latest || entry.end > latest ? entry.end : latest,
        null
      );

      return { tag, index, entries, latestEnd };
    })
    .filter((item) => item.entries.length > 0);

  if (!candidates.length) return [];

  candidates.sort((a, b) => {
    if (a.latestEnd !== b.latestEnd) {
      return b.latestEnd.localeCompare(a.latestEnd);
    }

    if (a.entries.length !== b.entries.length) {
      return b.entries.length - a.entries.length;
    }

    return a.index - b.index;
  });

  const selected = candidates[0];
  const latestByEnd = new Map();

  for (const entry of selected.entries) {
    const current = latestByEnd.get(entry.end);

    if (!current || (entry.filed ?? "") > (current.filed ?? "")) {
      latestByEnd.set(entry.end, entry);
    }
  }

  return [...latestByEnd.values()]
    .sort((a, b) => a.end.localeCompare(b.end))
    .slice(-5)
    .map((entry) => ({
      year: entry.end.slice(0, 4),
      end: entry.end,
      value: entry.val,
    }));
}

function instantFact(facts, tags, asOf) {
  const gaap = facts.facts?.["us-gaap"] ?? {};

  for (const tag of tags) {
    const entries = gaap[tag]?.units?.USD ?? [];

    const valid = entries
      .filter(
        (entry) =>
          entry.form === "10-K" &&
          entry.end === asOf &&
          !entry.start
      )
      .sort((a, b) =>
        (b.filed ?? "").localeCompare(a.filed ?? "")
      );

    if (valid.length) {
      return {
        value: valid[0].val,
        end: valid[0].end,
        tag,
      };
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

  const period = revenue.at(-1)?.end ?? null;

  const operating = period
    ? annualFacts(facts, ["OperatingIncomeLoss"], period)
    : [];

  const net = period
    ? annualFacts(facts, ["NetIncomeLoss"], period)
    : [];

  const latestRevenue = revenue.at(-1)?.value ?? null;
  const priorRevenue = revenue.at(-2)?.value ?? null;
  const latestOperating = operating.at(-1)?.value ?? null;
  const latestNet = net.at(-1)?.value ?? null;

  const assets = period
    ? instantFact(facts, ["Assets"], period)
    : null;

  // Primero intentamos obtener los pasivos directamente.
  const reportedLiabilities = period
    ? instantFact(facts, ["Liabilities"], period)
    : null;

  // Si no existen, buscamos el patrimonio neto consolidado.
  const equity = period
    ? instantFact(
        facts,
        [
          "StockholdersEquityIncludingPortionAttributableToNoncontrollingInterest",
          "StockholdersEquity",
        ],
        period
      )
    : null;

  // Solo calculamos pasivos si activos y patrimonio corresponden
  // al mismo cierre fiscal.
  const calculatedLiabilities =
    !reportedLiabilities && assets && equity
      ? {
          value: assets.value - equity.value,
          end: period,
        }
      : null;

  const liabilities =
    reportedLiabilities || calculatedLiabilities;

  const liabilitiesSource = reportedLiabilities
    ? "reported"
    : calculatedLiabilities
      ? "calculated"
      : null;

  const cash = period
    ? instantFact(
        facts,
        [
          "CashAndCashEquivalentsAtCarryingValue",
          "CashCashEquivalentsRestrictedCashAndCashEquivalents",
        ],
        period
      )
    : null;

  const longDebt = period
    ? instantFact(
        facts,
        ["LongTermDebtNoncurrent", "LongTermDebt"],
        period
      )
    : null;

  const currentDebt = period
    ? instantFact(
        facts,
        ["LongTermDebtCurrent", "ShortTermBorrowings"],
        period
      )
    : null;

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
        latestRevenue != null &&
        priorRevenue != null &&
        priorRevenue !== 0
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
      liabilitiesSource,

      cash: cash?.value ?? null,
      debt,

      debtToAssets:
        assets?.value && debt != null
          ? debt / assets.value
          : null,
    },

    revenueHistory: revenue,

    sources: {
      companyFacts: `${FACTS_URL}${String(cik).padStart(10, "0")}.json`,
      filings: `https://www.sec.gov/edgar/browse/?CIK=${cik}`,
    },

    methodology:
      "Cifras anuales de formularios 10-K. Los resultados y el balance se comparan con el mismo cierre fiscal que los ingresos. Los ratios son cálculos propios. Cuando los pasivos no están disponibles directamente, pueden calcularse como activos menos patrimonio neto del mismo período. Los datos faltantes no se estiman.",
  };
}

export async function companyReport(cik) {
  const url = `${FACTS_URL}${String(cik).padStart(10, "0")}.json`;
  const facts = await secJson(url, 3600);

  return buildReport(facts, cik);
                            }
    
