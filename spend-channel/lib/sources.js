
const S = "https://serpapi.com/search.json";

// Convert Google's Unix timestamps (seconds) into ISO date strings.
function normalizeDate(value) {
  if (value === null || value === undefined || value === "") return null;

  // Unix timestamps from Google are in seconds.
  if (typeof value === "number" || /^\d{10,13}$/.test(String(value))) {
    const n = Number(value);
    const ms = n < 1e12 ? n * 1000 : n;
    const date = new Date(ms);
    return Number.isNaN(date.getTime()) ? null : date.toISOString();
  }

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

// Google Ads Transparency Center via SerpApi.
export async function fetchCreatives(domain) {
  const out = [];
  let token;

  const pages = Math.max(1, Number(process.env.TC_MAX_PAGES) || 5);

  for (let i = 0; i < pages; i++) {
    const p = new URLSearchParams({
      engine: "google_ads_transparency_center",
      text: domain,
      region: process.env.TC_REGION || "2356",
      num: "100",
      api_key: process.env.SERPAPI_KEY
    });

    if (token) p.set("next_page_token", token);

    const r = await fetch(`${S}?${p}`);

    if (!r.ok) {
      throw new Error(`SerpApi HTTP ${r.status}`);
    }

    const j = await r.json();

    if (j.error) throw new Error(j.error);

    out.push(...(j.ad_creatives || []));

    token = j.serpapi_pagination?.next_page_token;

    if (!token) break;
  }

  return out.map(c => ({
    id: c.ad_creative_id || c.creative_id || c.id,
    advertiser: c.advertiser,
    format: String(c.format || "").toLowerCase(),
    first: normalizeDate(c.first_shown),
    last: normalizeDate(c.last_shown),
    days: Number(c.total_days_shown) || 0,
    link: c.details_link
  })).filter(c => c.first && c.last);
}

// Semrush: optional monthly paid-search estimates.
export async function fetchSemrush(domain) {
  if (!process.env.SEMRUSH_KEY) return null;

  const p = new URLSearchParams({
    type: "domain_rank_history",
    key: process.env.SEMRUSH_KEY,
    domain,
    database: process.env.SEMRUSH_DATABASE || "in",
    display_limit: "13",
    export_columns: "Dt,Ad,At,Ac"
  });

  const response = await fetch(`https://api.semrush.com/?${p}`);
  const t = await response.text();

  if (!response.ok || t.startsWith("ERROR")) {
    throw new Error("Semrush: " + t.trim());
  }

  return t.trim().split("\n").slice(1).map(line => {
    const [Dt, Ad, At, Ac] = line.split(";");

    return {
      month: `${Dt.slice(0, 4)}-${Dt.slice(4, 6)}`,
      keywords: Number(Ad),
      traffic: Number(At),
      cost: Number(Ac)
    };
  });
}
