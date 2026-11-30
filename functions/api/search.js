import { searchCompanies } from "../_lib/sec.js";

export async function onRequestGet({ request }) {
  const url = new URL(request.url);
  const query = (url.searchParams.get("q") || "").trim();
  if (query.length < 1 || query.length > 40 || !/^[a-zA-Z0-9 .&-]+$/.test(query)) {
    return Response.json({ error: "Escribí un ticker o nombre de empresa válido." }, { status: 400 });
  }
  try {
    const results = await searchCompanies(query);
    return Response.json({ results }, { headers: { "Cache-Control": "public, max-age=300" } });
  } catch (error) {
    return Response.json({ error: error.message || "No pudimos buscar empresas." }, { status: error.status === 404 ? 404 : 502 });
  }
}
