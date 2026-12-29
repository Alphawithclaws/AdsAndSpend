
const D = 864e5;

function timestamp(value) {
  if (value === null || value === undefined || value === "") return NaN;

  if (typeof value === "number" || /^\d{10,13}$/.test(String(value))) {
    const n = Number(value);
    return n < 1e12 ? n * 1000 : n;
  }

  return Date.parse(value);
}

export function lastMonths(n = 12) {
  const now = new Date();
  const months = [];

  for (let i = n - 1; i >= 0; i--) {
    months.push(
      new Date(Date.UTC(
        now.getUTCFullYear(),
        now.getUTCMonth() - i,
        1
      ))
    );
  }

  return months;
}

const key = d => d.toISOString().slice(0, 7);

const FMT = {
  text: "Search",
  image: "Display",
  video: "YouTube"
};

const chan = f =>
  FMT[String(f || "").toLowerCase()] || "Other";

// Calculate creative-days per month.
export function activity(creatives, months) {
  const series = months.map(() => 0);
  const mix = {};

  months.forEach((m, i) => {
    const start = +m;

    const end = Date.UTC(
      m.getUTCFullYear(),
      m.getUTCMonth() + 1,
      1
    );

    for (const c of creatives) {
      const first = timestamp(c.first);
      const last = timestamp(c.last);

      if (!Number.isFinite(first) || !Number.isFinite(last)) {
        continue;
      }

      const days = Math.max(
        0,
        Math.min(end, last + D) - Math.max(start, first)
      ) / D;

      if (days <= 0) continue;

      series[i] += days;

      const channel = chan(c.format);
      mix[channel] = (mix[channel] || 0) + days;
    }
  });

  const dim = months.map(m =>
    new Date(Date.UTC(
      m.getUTCFullYear(),
      m.getUTCMonth() + 1,
      0
    )).getUTCDate()
  );

  return {
    avgLiveCreatives: series.map(
      (v, i) => +(v / dim[i]).toFixed(1)
    ),
    mix
  };
}

export function build(brands, months) {
  const labels = months.map(m =>
    m.toLocaleString("en", {
      month: "short",
      timeZone: "UTC"
    }) + " " + String(m.getUTCFullYear()).slice(2)
  );

  const keys = months.map(key);

  const max = Math.max(
    1,
    ...brands.flatMap(b => b.activity.avgLiveCreatives)
  );

  return {
    labels,
    updatedAt: new Date().toISOString(),

    brands: brands.map(b => {
      const now = Date.now();

      const cur = b.creatives.filter(c => {
        const last = timestamp(c.last);
        return Number.isFinite(last) &&
          now - last < 2 * D &&
          last <= now;
      });

      const longest = [...b.creatives].sort(
        (x, y) => (y.days || 0) - (x.days || 0)
      )[0];

      const tot =
        Object.values(b.activity.mix).reduce(
          (a, v) => a + v,
          0
        ) || 1;

      return {
        name: b.name,
        color: b.color,
        domain: b.domain,
        error: b.error,

        totalCreatives: b.creatives.length,
        liveNow: cur.length,

        longestRunningDays: longest?.days || 0,
        longestLink: longest?.link,

        avgLiveCreatives: b.activity.avgLiveCreatives,

        activityIndex: b.activity.avgLiveCreatives.map(
          v => +(v / max * 100).toFixed(1)
        ),

        channelShare: Object.fromEntries(
          Object.entries(b.activity.mix).map(
            ([k, v]) => [k, +(v / tot * 100).toFixed(1)]
          )
        ),

        paidSearchCostUSD: b.semrush
          ? keys.map(k =>
              b.semrush.find(r => r.month === k)?.cost ?? null
            )
          : null
      };
    })
  };
}
