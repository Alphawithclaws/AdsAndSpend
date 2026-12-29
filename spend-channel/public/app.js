let D, chart, tab = "spend";
const $ = s => document.querySelector(s);
async function load(refresh) {
  $("#stamp").textContent = "Fetching live data…";
  const r = await fetch("/api/spend" + (refresh ? "?refresh=1" : "")), j = await r.json();
  if (j.error) { $("#err").textContent = j.error; $("#stamp").textContent = "Error"; return; }
  D = j; $("#err").textContent = D.brands.filter(b => b.error).map(b => `${b.name}: ${b.error}`).join(" · ");
  $("#stamp").textContent = "Updated " + new Date(D.updatedAt).toLocaleTimeString();
  const opts = [["activityIndex", "Ad activity index (0–100)"]];
  if (D.semrushEnabled) opts.push(["paidSearchCostUSD", "Paid-search cost, est. (USD)"]);
  const cur = $("#metric").value;
  $("#metric").innerHTML = opts.map(o => `<option value="${o[0]}">${o[1]}</option>`).join("");
  if (opts.some(o => o[0] === cur)) $("#metric").value = cur;
  render(); cards();
}
function render() {
  chart?.destroy(); const ctx = $("#chart");
  const base = { responsive: true, maintainAspectRatio: false, plugins: { legend: { position: "bottom" } } };
  if (tab === "spend") {
    const m = $("#metric").value;
    $("#metric").style.display = "";
    $("#desc").textContent = m === "activityIndex"
      ? "Ad activity index (0–100, 100 = busiest brand-month): creatives live per day on Google, from the Ads Transparency Center. This is activity, not ₹ spend."
      : "Estimated monthly paid-search cost in USD from Semrush. Modelled estimates, not reported spend.";
    chart = new Chart(ctx, { type: "line", data: { labels: D.labels, datasets: D.brands.map(b => ({
      label: b.name, data: b[m] || [], borderColor: b.color, backgroundColor: b.color, tension: .3, borderWidth: 3, pointRadius: 3, spanGaps: true })) },
      options: { ...base, interaction: { mode: "index", intersect: false }, scales: { y: { beginAtZero: true } } } });
  } else {
    $("#metric").style.display = "none";
    $("#desc").textContent = "Share of creative-days by Google surface over the last 12 months (text = Search, image = Display, video = YouTube).";
    const chs = ["Search", "Display", "YouTube", "Other"], col = ["#b08d4a", "#4a6fb5", "#b5533c", "#999"];
    chart = new Chart(ctx, { type: "bar", data: { labels: D.brands.map(b => b.name), datasets: chs.map((c, i) => ({
      label: c, data: D.brands.map(b => b.channelShare[c] || 0), backgroundColor: col[i] })) },
      options: { ...base, scales: { x: { stacked: true }, y: { stacked: true, max: 100, title: { display: true, text: "% of creative-days" } } } } });
  }
  const top = [...D.brands].sort((a, b) => b.liveNow - a.liveNow)[0];
  $("#note").textContent = top?.liveNow ? `${top.name} has the most creatives live right now (${top.liveNow}). Ad count signals effort, not ₹ spend: one large video can outspend fifty text ads.` : "No live creatives found. Check domains in competitors.json.";
}
function cards() {
  $("#cards").innerHTML = D.brands.map(b => {
    const top = Object.entries(b.channelShare).sort((x, y) => y[1] - x[1])[0];
    return `<div class="bc"><div class="top"><span class="pill" style="background:${b.color}22;color:${b.color}">● ${b.name}</span><span>Primary: ${top ? top[0] : "n/a"}</span></div>
    ${b.liveNow} creatives live now, ${b.totalCreatives} seen in the Transparency Center. Longest-running creative: ${b.longestRunningDays} days${b.longestLink ? ` (<a href="${b.longestLink}" target="_blank" rel="noopener">view</a>)` : ""}.</div>`;
  }).join("");
}
document.querySelectorAll(".tabs button").forEach(b => b.onclick = () => {
  document.querySelectorAll(".tabs button").forEach(x => x.classList.remove("on")); b.classList.add("on"); tab = b.dataset.t; D && render(); });
$("#metric").onchange = render; $("#refresh").onclick = () => load(true);
load(); setInterval(() => load(), 10 * 60 * 1000);
