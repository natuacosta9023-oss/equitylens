import { companyReport } from "../../_lib/sec.js";

export async function onRequestGet({ params }) {
  const cik = Number(params.cik);
  if (!Number.isSafeInteger(cik) || cik < 1 || cik > 9999999999) {
    return Response.json({ error: "Identificador de empresa inválido." }, { status: 400 });
  }
  try {
    const report = await companyReport(cik);
    return Response.json(report, { headers: { "Cache-Control": "public, max-age=900, s-maxage=3600" } });
  } catch (error) {
    return Response.json({ error: error.message || "No pudimos cargar el informe." }, { status: error.status === 404 ? 404 : 502 });
  }
      }
