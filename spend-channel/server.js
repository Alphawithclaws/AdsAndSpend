import "dotenv/config";
import express from "express";
import { readFileSync } from "fs";
import { fetchCreatives, fetchSemrush } from "./lib/sources.js";
import { lastMonths, activity, build } from "./lib/metrics.js";

const app = express(), brands = JSON.parse(readFileSync("competitors.json", "utf8"));
let cache = null, at = 0, inflight = null;

async function load() {
  const months = lastMonths(12);
  const rows = await Promise.all(brands.map(async b => {
    try {
      const [creatives, semrush] = await Promise.all([fetchCreatives(b.domain), fetchSemrush(b.domain).catch(e => { console.warn(e.message); return null; })]);
      return { ...b, creatives, semrush, activity: activity(creatives, months) };
    } catch (e) { console.error(b.name, e.message); return { ...b, creatives: [], activity: activity([], months), error: e.message }; }
  }));
  return build(rows, months);
}

app.get("/api/spend", async (req, res) => {
  if (!process.env.SERPAPI_KEY) return res.status(500).json({ error: "Set SERPAPI_KEY in .env" });
  const ttl = (+process.env.CACHE_MINUTES || 60) * 6e4;
  if (req.query.refresh || !cache || Date.now() - at > ttl) {
    inflight ||= load().then(d => { cache = d; at = Date.now(); }).finally(() => inflight = null);
    try { await inflight; } catch (e) { return res.status(502).json({ error: e.message }); }
  }
  res.json({ ...cache, semrushEnabled: !!process.env.SEMRUSH_KEY });
});
app.use(express.static("public"));
app.listen(process.env.PORT || 3000, () => console.log("http://localhost:" + (process.env.PORT || 3000)));
