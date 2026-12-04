
const $ = (id) => document.getElementById(id);

const form = $("search-form");
const input = $("company-search");
const button = $("search-button");
const results = $("search-results");
const message = $("search-message");
const reportSection = $("report-section");
const reportStatus = $("report-status");

const getLocale = () =>
  window.EquityLensI18n?.locale || "en-US";

const createFormatters = () => {
  const locale = getLocale();

  return {
    money: new Intl.NumberFormat(locale, {
      style: "currency",
      currency: "USD",
      maximumFractionDigits: 0,
      notation: "compact",
      compactDisplay: "short",
    }),

    compact: new Intl.NumberFormat(locale, {
      maximumFractionDigits: 1,
      notation: "compact",
    }),

    percent: new Intl.NumberFormat(locale, {
      style: "percent",
      maximumFractionDigits: 1,
      signDisplay: "always",
    }),

    plainPercent: new Intl.NumberFormat(locale, {
      style: "percent",
      maximumFractionDigits: 1,
    }),
  };
};

let formatters = createFormatters();

const money = { format: (v) => formatters.money.format(v) };
const compact = { format: (v) => formatters.compact.format(v) };
const percent = { format: (v) => formatters.percent.format(v) };
const plainPercent = { format: (v) => formatters.plainPercent.format(v) };

let lastReport = null;
let lastSelectedCompany = null;

window.addEventListener("equitylens:languagechange", () => {
  formatters = createFormatters();

  if (lastReport && lastSelectedCompany) {
    renderReport(lastReport, lastSelectedCompany);
  }
});


$("year").textContent = new Date().getFullYear();

const fmtMoney = (v) =>
  v == null ? "Sin dato" : money.format(v);

const fmtPct = (v) =>
  v == null ? "Sin dato" : percent.format(v);

const fmtDate = (v) =>
  v
    ? new Date(`${v}T00:00:00`).toLocaleDateString(getLocale(), {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : window.EquityLensI18n?.translate("Período no disponible") ||
      "Period unavailable";

function setMessage(text, type = "") {
  message.textContent = text;
  message.className = `notice ${type}`;
  message.hidden = !text;
}

function setBusy(busy) {
  button.disabled = busy;
  button.innerHTML = busy
    ? 'Buscando… <span>↗</span>'
    : 'Analizar empresa <span>↗</span>';
}

function renderResults(items) {
  results.replaceChildren();

  if (!items.length) {
    results.hidden = true;
    setMessage(
      "No encontramos coincidencias. Probá con el ticker o el nombre legal de la empresa."
    );
    return;
  }

  const label = document.createElement("p");
  label.className = "results-label";
  label.textContent = "RESULTADOS · ELEGÍ UNA EMPRESA";
  results.append(label);

  for (const item of items) {
    const row = document.createElement("button");
    row.type = "button";
    row.className = "result-row";

    const ticker = document.createElement("span");
    ticker.className = "result-ticker";
    ticker.textContent = item.ticker;

    const name = document.createElement("span");
    name.className = "result-name";
    name.textContent = item.name;

    const arrow = document.createElement("span");
    arrow.className = "result-arrow";
    arrow.textContent = "↗";

    row.append(ticker, name, arrow);
    row.addEventListener("click", () => loadReport(item));

    results.append(row);
  }

  results.hidden = false;
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const query = input.value.trim();
  if (!query) return;

  setBusy(true);
  setMessage("");
  results.hidden = true;
  reportSection.hidden = true;
  reportStatus.hidden = true;

  try {
    const response = await fetch(
      `/api/search?q=${encodeURIComponent(query)}`,
      { cache: "no-store" }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "No pudimos buscar esa empresa.");
    }

    renderResults(data.results || []);
  } catch (error) {
    setMessage(
      error.message || "Error de conexión. Probá de nuevo.",
      "error"
    );
  } finally {
    setBusy(false);
  }
});

async function loadReport(company) {
  results.hidden = true;
  setMessage("");
  reportSection.hidden = true;
  reportStatus.hidden = false;

  reportStatus.scrollIntoView({
    behavior: "smooth",
    block: "center",
  });

  try {
    const response = await fetch(
      `/api/company/${company.cik}?refresh=${Date.now()}`,
      { cache: "no-store" }
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || "No pudimos cargar el informe.");
    }

    lastReport = data;
lastSelectedCompany = company;

renderReport(lastReport, lastSelectedCompany);

    reportStatus.hidden = true;
    reportSection.hidden = false;

    reportSection.scrollIntoView({
      behavior: "smooth",
      block: "start",
    });
  } catch (error) {
    reportStatus.hidden = true;
    setMessage(
      error.message || "No pudimos cargar el informe.",
      "error"
    );
  }
}

function metric(label, value, detail) {
  const card = document.createElement("article");
  card.className = "metric-card";

  const p = document.createElement("p");
  p.textContent = label;

  const strong = document.createElement("strong");
  strong.textContent = value;

  const span = document.createElement("span");
  span.textContent = detail;

  card.append(p, strong, span);

  return card;
}

function renderChart(series) {
  const host = $("revenue-chart");
  host.replaceChildren();

  if (!series || series.length < 2) {
    const p = document.createElement("p");
    p.className = "empty-data";
    p.textContent =
      "No hay una serie anual comparable disponible para este indicador.";

    host.append(p);
    return;
  }

  const values = series.map((x) => x.value);
  const max = Math.max(...values);
  const min = Math.min(...values);
  const range = max - min || 1;

  const coords = series.map((x, i) => ({
    ...x,
    x: 22 + i * (476 / (series.length - 1)),
    y: 112 - ((x.value - min) / range) * 78,
  }));

  const path = coords
    .map(
      (p, i) =>
        `${i ? "L" : "M"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`
    )
    .join(" ");

  const svg = document.createElementNS(
    "http://www.w3.org/2000/svg",
    "svg"
  );

  svg.setAttribute("viewBox", "0 0 520 145");
  svg.setAttribute("role", "img");
  svg.setAttribute(
    "aria-label",
    "Evolución anual de ingresos reportados"
  );

  const grid = document.createElementNS(svg.namespaceURI, "path");
  grid.setAttribute("class", "chart-gridline");
  grid.setAttribute("d", "M20 112H505 M20 73H505 M20 34H505");
  svg.append(grid);

  const area = document.createElementNS(svg.namespaceURI, "path");
  area.setAttribute("class", "chart-area");
  area.setAttribute(
    "d",
    `${path} L${coords.at(-1).x},120 L${coords[0].x},120 Z`
  );
  svg.append(area);

  const line = document.createElementNS(svg.namespaceURI, "path");
  line.setAttribute("class", "chart-line");
  line.setAttribute("d", path);
  svg.append(line);

  for (const p of coords) {
    const dot = document.createElementNS(svg.namespaceURI, "circle");
    dot.setAttribute("class", "chart-dot");
    dot.setAttribute("cx", p.x);
    dot.setAttribute("cy", p.y);
    dot.setAttribute("r", "4");
    svg.append(dot);

    const text = document.createElementNS(svg.namespaceURI, "text");
    text.setAttribute("class", "chart-year");
    text.setAttribute("x", p.x);
    text.setAttribute("y", "139");
    text.setAttribute("text-anchor", "middle");
    text.textContent = p.year;
    svg.append(text);
  }

  host.append(svg);

  const valuesEl = document.createElement("div");
  valuesEl.className = "chart-values";

  for (const p of coords) {
    const span = document.createElement("span");
    span.textContent = `${p.year}: ${fmtMoney(p.value)}`;
    valuesEl.append(span);
  }

  host.append(valuesEl);
}

function renderReport(report, selected) {
  const m = report.metrics;

  $("report-company").textContent = report.company;
  $("report-ticker").textContent = selected.ticker;

  $("report-period").textContent =
    `Último ejercicio anual disponible · ${fmtDate(report.period)}`;

  // Explicación de la procedencia de los pasivos.
  const liabilitiesDetail =
    m.liabilitiesSource === "calculated"
      ? "Calculado: activos menos patrimonio neto"
      : m.liabilitiesSource === "reported"
        ? "Balance reportado por la empresa"
        : "No disponible para este período";

  const cards = [
    ["Ingresos", fmtMoney(m.revenue), "Último ejercicio anual"],

    [
      "Crecimiento de ingresos",
      fmtPct(m.revenueGrowth),
      "Variación interanual",
    ],

    [
      "Resultado operativo",
      fmtMoney(m.operatingIncome),
      "Cifras reportadas",
    ],

    [
      "Margen operativo",
      fmtPct(m.operatingMargin),
      "Resultado operativo / ingresos",
    ],

    [
      "Resultado neto",
      fmtMoney(m.netIncome),
      "Cifras reportadas",
    ],

    [
      "Margen neto",
      fmtPct(m.netMargin),
      "Resultado neto / ingresos",
    ],

    [
      "Activos",
      fmtMoney(m.assets),
      "Balance reportado",
    ],

    [
      "Pasivos",
      fmtMoney(m.liabilities),
      liabilitiesDetail,
    ],

    [
      "Efectivo",
      fmtMoney(m.cash),
      "Balance reportado",
    ],

    [
      "Deuda",
      fmtMoney(m.debt),
      "Largo y corto plazo, si está disponible",
    ],

    [
      "Deuda / activos",
      m.debtToAssets == null
        ? "Sin dato"
        : plainPercent.format(m.debtToAssets),
      "Deuda reportada sobre activos",
    ],
  ];

  const grid = $("metric-grid");

  grid.replaceChildren(...cards.map((c) => metric(...c)));

  renderChart(report.revenueHistory);

  $("report-footnote").textContent =
  `${window.EquityLensI18n?.translate(report.methodology) || report.methodology} ${window.EquityLensI18n?.translate("Corte del período:")} ${fmtDate(report.period)}. ${window.EquityLensI18n?.translate("Algunos conceptos pueden no estar disponibles para todas las compañías.")}`;
  const links = $("source-links");
  links.replaceChildren();

  for (const [label, href] of [
    ["Ver presentaciones SEC ↗", report.sources.filings],
    ["Ver datos estructurados ↗", report.sources.companyFacts],
  ]) {
    const a = document.createElement("a");
    a.href = href;
    a.target = "_blank";
    a.rel = "noreferrer";
    a.textContent = label;

    links.append(a);
  }
  }
  
