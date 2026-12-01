
import { companyReport } from "../_lib/sec.js";

export async function onRequestGet({ request }) {
  const url = new URL(request.url);

  const cikA = Number(url.searchParams.get("a"));
  const cikB = Number(url.searchParams.get("b"));

  const validA = Number.isSafeInteger(cikA) && cikA > 0 && cikA <= 9999999999;
  const validB = Number.isSafeInteger(cikB) && cikB > 0 && cikB <= 9999999999;

  if (!validA || !validB) {
    return Response.json(
      { error: "Debés indicar dos identificadores de empresa válidos." },
      { status: 400 }
    );
  }

  if (cikA === cikB) {
    return Response.json(
      { error: "Elegí dos empresas diferentes." },
      { status: 400 }
    );
  }

  try {
    const [companyA, companyB] = await Promise.all([
      companyReport(cikA),
      companyReport(cikB),
    ]);

    return Response.json(
      {
        comparison: {
          companyA,
          companyB,
        },
      },
      {
        headers: {
          "Cache-Control": "public, max-age=900, s-maxage=3600",
        },
      }
    );
  } catch (error) {
    return Response.json(
      {
        error: error.message || "No pudimos comparar las empresas.",
      },
      {
        status: error.status === 404 ? 404 : 502,
      }
    );
  }
    }
  
