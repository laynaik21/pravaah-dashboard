{
// ---------- helpers ----------
const IST = 19800000;
const $ = s => document.querySelector(s);
const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const ms = s => (s ? Date.parse(s) : NaN);
const dayKey = s => (s ? new Date(ms(s) + IST).toISOString().slice(0, 10) : null);
const keyOf = d => new Date(d.getTime() + IST).toISOString().slice(0, 10);
const addDays = (k, n) => new Date(Date.parse(k + "T00:00:00Z") + n * 864e5).toISOString().slice(0, 10);
const dayLabel = k => new Date(k + "T00:00:00Z").toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
const shortDay = k => new Date(k + "T00:00:00Z").toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "UTC" });
const timeLabel = s => new Date(ms(s) + IST).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "UTC" });
const stamp = d => new Date(d.getTime() + IST).toLocaleString("en-IN", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit", timeZone: "UTC" });
const median = a => { const v = a.filter(x => x != null && !isNaN(x)).sort((x, y) => x - y); if (!v.length) return null; const m = v.length >> 1; return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2; };
const hrs = h => (h == null ? "–" : h < 1 ? Math.round(h * 60) + " min" : h.toFixed(1) + " h");
const pct = (a, b) => (b ? Math.round((100 * a) / b) : null);
const ago = h => (h < 24 ? Math.round(h) + " h" : (h / 24).toFixed(1) + " days");

const PROPS = ["CE", "ISNB", "CM and CMO", "Avirat Gujarat"];
const PCOL = { CE: "var(--p1)", ISNB: "var(--p2)", "CM and CMO": "var(--p3)", "Avirat Gujarat": "var(--p4)" };
const pcol = p => PCOL[p] || "var(--ink2)";
const OPEN = ["Planned", "Writing", "Writing Done", "In Production", "Production Done"];
const isOpen = i => OPEN.includes(i.stage);
const since = i => ({ Planned: i.created, Writing: i.ws, "Writing Done": i.wd, "In Production": i.ps, "Production Done": i.pd }[i.stage] || i.created);
const owner = i => i.stage === "Production Done" ? "Property Lead (to post)" : (["Planned", "Writing"].includes(i.stage) ? i.cw : i.gd.join(", ")) || "";
const status = v => (v == null ? ["", "No data"] : v >= 90 ? ["s-good", "Good"] : v >= 70 ? ["s-warn", "Fair"] : v >= 50 ? ["s-serious", "Weak"] : ["s-bad", "Poor"]);
const chipPct = v => { const [c, l] = status(v); return v == null ? '<span class="chip">–</span>' : `<span class="chip ${c}">${v}% · ${l}</span>`; };

// ---------- state ----------
let DB = null;
const S = { day: null, wallMode: "day", wallDay: null, wallProp: "", wallPlat: "", wallFmt: "", wallQ: "", effRange: 30, compRange: 7, repMode: "week", repKey: null };
try { Object.assign(S, JSON.parse(localStorage.getItem("pravaah-ui") || "{}"), { day: null, wallDay: null }); } catch (e) {}
const save = () => { try { localStorage.setItem("pravaah-ui", JSON.stringify(S)); } catch (e) {} };
const nowMs = () => DB.now.getTime();
const today = () => keyOf(DB.now);

// ---------- load ----------
async function load() {
  const btn = $("#refresh");
  btn.disabled = true; btn.textContent = "Refreshing…";
  try {
    DB = await window.PravaahData.load();
    $("#updated").textContent = `Updated ${stamp(DB.updated)} · ${DB.source}` + (DB.user ? ` · ${DB.user}` : "");
    $("#signout").hidden = !DB.user;
    render();
  } catch (e) {
    $("#updated").textContent = "Could not load: " + e.message;
    $("#main").innerHTML = `<p class="empty">The dashboard could not read the Content Board: ${esc(e.message)}. Press Refresh now to try again.</p>`;
  } finally { btn.disabled = false; btn.textContent = "Refresh now"; }
}

// ---------- small renderers ----------
const kpi = (n, l, d = "", alert = false) => `<div class="kpi${alert ? " alert" : ""}"><div class="n">${n}</div><div class="l">${l}</div>${d ? `<div class="d">${d}</div>` : ""}</div>`;
const legend = () => `<div class="legend">${PROPS.map(p => `<span style="--c:${pcol(p)}">${esc(p)}</span>`).join("")}</div>`;
const delta = (a, b, good = "up", unit = "") => { if (a == null || b == null) return ""; const d = a - b; if (!d) return "same as before"; const better = good === "up" ? d > 0 : d < 0; return `<span class="${better ? "up" : "down"}">${d > 0 ? "▲" : "▼"} ${Math.abs(Math.round(d * 10) / 10)}${unit}</span> vs previous`; };

function stackCols(days, groups) { // days: keys, groups: key -> {prop: n}
  const max = Math.max(1, ...days.map(k => PROPS.reduce((s, p) => s + (groups[k]?.[p] || 0), 0)));
  const step = days.length > 16 ? Math.ceil(days.length / 10) : 1;
  return `<div class="cols">${days.map(k => {
    const g = groups[k] || {}, tot = PROPS.reduce((s, p) => s + (g[p] || 0), 0);
    const tip = `${dayLabel(k)}: ${tot} posted` + PROPS.filter(p => g[p]).map(p => ` · ${p} ${g[p]}`).join("");
    return `<div class="col" data-tip="${esc(tip)}">${PROPS.filter(p => g[p]).map(p => `<i style="--c:${pcol(p)};height:${(100 * g[p]) / max}%"></i>`).join("")}</div>`;
  }).join("")}</div><div class="xl">${days.map((k, i) => `<span>${i % step ? "" : shortDay(k)}</span>`).join("")}</div>${legend()}`;
}
function bars(list, unit = "") { // list: [{label, value, c, tip}]
  const max = Math.max(1, ...list.map(x => x.value));
  return `<div class="rows">${list.map(x => `<div class="row" data-tip="${esc(x.tip || x.label + ": " + x.value + unit)}"><span>${x.dot ? `<i class="pdot" style="--c:${x.c}"></i>` : ""}${esc(x.label)}</span><span class="t"><i style="--c:${x.c || "var(--accent)"};width:${(100 * x.value) / max}%"></i></span><b>${x.text ?? x.value}</b></div>`).join("")}</div>`;
}
function stackedRows(list) { // list: [{label, parts:{prop:n}}]
  const max = Math.max(1, ...list.map(x => PROPS.reduce((s, p) => s + (x.parts[p] || 0), 0)));
  return `<div class="rows">${list.map(x => { const tot = PROPS.reduce((s, p) => s + (x.parts[p] || 0), 0);
    return `<div class="row" data-tip="${esc(x.label + ": " + tot + PROPS.filter(p => x.parts[p]).map(p => ` · ${p} ${x.parts[p]}`).join(""))}"><span>${esc(x.label)}</span><span class="t">${PROPS.filter(p => x.parts[p]).map(p => `<i style="--c:${pcol(p)};width:${(100 * x.parts[p]) / max}%"></i>`).join("")}</span><b>${tot}</b></div>`; }).join("")}</div>`;
}
const countBy = (arr, f) => arr.reduce((m, x) => { const k = f(x); if (k) m[k] = (m[k] || 0) + 1; return m; }, {});
const sortedCounts = o => Object.entries(o).sort((a, b) => b[1] - a[1]);

function postCard(i) {
  const fmt = esc(i.fmt), plats = i.platforms.join(" · ") || "Platform unknown";
  const href = i.url || (window.PRAVAAH.live.site + "/Lists/Content%20Board/DispForm.aspx?ID=" + i.id);
  return `<a class="post" data-id="${i.id}" href="${esc(href)}" target="_blank" rel="noopener">
    <div class="thumb" style="--c:${pcol(i.prop)}">${i.thumb ? `<img src="${esc(i.thumb)}" alt="" loading="lazy">` : ""}<span class="fmt">${fmt}</span><span class="tt">${esc(i.title)}</span></div>
    <div class="meta"><span><b>${esc(i.prop)}</b> · ${i.po ? timeLabel(i.po) : ""} · ${esc(plats)}</span>
    <span>${esc(i.cw || "–")} · ${esc(i.gd.join(", ") || "–")}</span>
    ${i.url ? '<span class="go">Open post ↗</span>' : '<span class="miss">Post link missing</span>'}</div></a>`;
}

function attention(D) {
  const now = nowMs();
  return DB.items.filter(isOpen).map(i => {
    const age = (now - ms(since(i))) / 36e5, t = dayKey(i.target);
    const why = [];
    if (t && t < D) why.push(["s-bad", "Overdue since " + shortDay(t)]);
    if (age > 24 && i.stage !== "Planned") why.push(["s-serious", i.stage + " for " + ago(age)]);
    if (!i.cw || !i.gd.length) why.push(["s-warn", !i.cw ? "No writer" : "No editor"]);
    return { i, age, why };
  }).filter(x => x.why.length).sort((a, b) => b.why.length - a.why.length || b.age - a.age);
}
const attnTable = list => `<div class="scroll"><table><thead><tr><th>Piece</th><th>Property</th><th>Stage</th><th>Owner now</th><th>Why</th></tr></thead><tbody>${
  list.map(({ i, why }) => `<tr><td><a href="${esc(window.PRAVAAH.live.site)}/Lists/Content%20Board/DispForm.aspx?ID=${i.id}" target="_blank" rel="noopener">${esc(i.title)}</a><br><small>${esc(i.cid)}</small></td><td><i class="pdot" style="--c:${pcol(i.prop)}"></i>${esc(i.prop)}</td><td>${esc(i.stage)}</td><td>${esc(owner(i) || "–")}</td><td>${why.map(([c, l]) => `<span class="chip ${c}">${esc(l)}</span>`).join(" ")}</td></tr>`).join("")
}</tbody></table></div>`;

// ---------- views ----------
function vToday() {
  const D = S.day || today();
  const planned = DB.items.filter(i => dayKey(i.target) === D && i.stage !== "Dropped");
  const posted = DB.items.filter(i => i.stage === "Posted" && dayKey(i.po) === D);
  const onTime = planned.filter(i => i.stage === "Posted" && dayKey(i.po) <= D);
  const overdue = DB.items.filter(i => isOpen(i) && dayKey(i.target) && dayKey(i.target) < D);
  const waiting = DB.items.filter(i => i.stage === "Production Done");
  const noLink = DB.items.filter(i => i.stage === "Posted" && !i.url);
  const att = attention(D);
  const days = Array.from({ length: 14 }, (_, n) => addDays(D, n - 13));
  const g = {}; DB.items.filter(i => i.stage === "Posted").forEach(i => { const k = dayKey(i.po); (g[k] ||= {})[i.prop] = (g[k][i.prop] || 0) + 1; });
  const head = `${posted.length} ${posted.length === 1 ? "piece" : "pieces"} went live on ${dayLabel(D)}` + (waiting.length > 4 ? `; ${waiting.length} finished pieces are still waiting to be posted` : "");
  return `<div class="head"><div><h1>${esc(head)}</h1><p class="sub">${planned.length} planned for the day · ${overdue.length} overdue · ${noLink.length} posted pieces have no link</p></div>
    <div class="ctl"><label>Day<input type="date" id="dayPick" value="${D}" max="${today()}"></label></div></div>
  <div class="kpis">${kpi(posted.length, "Posted on " + shortDay(D), posted.filter(i => !i.url).length ? `${posted.filter(i => !i.url).length} without link` : "All with links")}
    ${kpi(planned.length ? pct(onTime.length, planned.length) + "%" : "–", "On time", `${onTime.length} of ${planned.length} planned`)}
    ${kpi(overdue.length, "Overdue now", "Past target, not posted", overdue.length > 10)}
    ${kpi(waiting.length, "Finished, not posted", "At Production Done", waiting.length > 10)}
    ${kpi(noLink.length, "Posted without link", "All time", noLink.length > 10)}</div>
  <div class="props">${PROPS.map(p => { const pl = planned.filter(i => i.prop === p), po = posted.filter(i => i.prop === p), ot = onTime.filter(i => i.prop === p), op = DB.items.filter(i => i.prop === p && isOpen(i));
    return `<div class="prop" style="--c:${pcol(p)}"><h3>${esc(p)}</h3><div class="n">${po.length} <small>posted</small></div>
      <div class="meter"><i style="width:${pl.length ? (100 * ot.length) / pl.length : 0}%"></i></div>
      <div class="note">${ot.length} of ${pl.length} planned delivered on time · ${op.length} in pipeline · ${op.filter(i => dayKey(i.target) < D).length} overdue</div></div>`; }).join("")}</div>
  <div class="grid2"><section class="card"><h2>Posted per day, last 14 days</h2>${stackCols(days, g)}</section>
    <section class="card"><h2>Posted on ${esc(shortDay(D))}</h2>${posted.length ? `<div class="wall" style="grid-template-columns:repeat(auto-fill,minmax(150px,1fr))">${posted.slice(0, 6).map(postCard).join("")}</div>${posted.length > 6 ? `<p class="note"><a href="#wall">See all ${posted.length} on the content wall</a></p>` : ""}` : '<p class="empty">Nothing marked Posted on this day yet.</p>'}</section></div>
  <section><h2>Needs attention (${att.length})</h2><p class="sub" style="margin:-6px 0 12px">Overdue, stuck more than 24 hours in a stage, or missing an owner. Worst first.</p>${att.length ? attnTable(att.slice(0, 15)) : '<p class="empty">Nothing needs attention.</p>'}${att.length > 15 ? `<p class="note">Showing 15 of ${att.length}. The full list is on the Pipeline page.</p>` : ""}</section>`;
}

function vWall() {
  const D = S.wallDay || today();
  const from = S.wallMode === "day" ? D : addDays(D, S.wallMode === "week" ? -6 : -29);
  let list = DB.items.filter(i => i.stage === "Posted" && dayKey(i.po) >= from && dayKey(i.po) <= D);
  if (S.wallProp) list = list.filter(i => i.prop === S.wallProp);
  if (S.wallPlat) list = list.filter(i => S.wallPlat === "none" ? !i.url : i.platforms.includes(S.wallPlat));
  if (S.wallFmt) list = list.filter(i => i.fmt === S.wallFmt);
  if (S.wallQ) { const q = S.wallQ.toLowerCase(); list = list.filter(i => (i.title + " " + i.cid + " " + i.cw + " " + i.gd.join(" ")).toLowerCase().includes(q)); }
  list.sort((a, b) => ms(b.po) - ms(a.po));
  const byDay = {}; list.forEach(i => (byDay[dayKey(i.po)] ||= []).push(i));
  const fmts = [...new Set(DB.items.map(i => i.fmt))].sort();
  const sel = (id, val, opts, all) => `<select id="${id}"><option value="">${all}</option>${opts.map(([v, l]) => `<option value="${esc(v)}"${v === val ? " selected" : ""}>${esc(l)}</option>`).join("")}</select>`;
  return `<div class="head"><div><h1>${list.length} ${list.length === 1 ? "post" : "posts"} ${S.wallMode === "day" ? "on " + dayLabel(D) : "from " + shortDay(from) + " to " + shortDay(D)}</h1>
    <p class="sub">Click a card to open the live post. Cards without a link open the piece on the Board.</p></div></div>
  <div class="ctl" style="margin-bottom:8px"><div class="seg" id="wallMode">${[["day", "Day"], ["week", "7 days"], ["month", "30 days"]].map(([v, l]) => `<button type="button" data-v="${v}" class="${S.wallMode === v ? "on" : ""}">${l}</button>`).join("")}</div>
    <label>${S.wallMode === "day" ? "Day" : "Ending"}<input type="date" id="wallDay" value="${D}" max="${today()}"></label>
    <label>Property${sel("wallProp", S.wallProp, PROPS.map(p => [p, p]), "All properties")}</label>
    <label>Platform${sel("wallPlat", S.wallPlat, [["Instagram", "Instagram"], ["Facebook", "Facebook"], ["X", "X"], ["YouTube", "YouTube"], ["none", "Link missing"]], "All platforms")}</label>
    <label>Format${sel("wallFmt", S.wallFmt, fmts.map(f => [f, f]), "All formats")}</label>
    <label>Search<input type="search" id="wallQ" value="${esc(S.wallQ)}" placeholder="Topic, ID or name"></label></div>
  ${Object.keys(byDay).length ? Object.entries(byDay).map(([k, arr]) => `<div class="day">${dayLabel(k)} · ${arr.length}</div><div class="wall">${arr.map(postCard).join("")}</div>`).join("") : '<p class="empty">No posts match. Try another day or clear the filters.</p>'}`;
}

function vPipeline() {
  const open = DB.items.filter(isOpen), now = nowMs();
  const att = attention(today());
  const stageRows = OPEN.map(s => ({ label: s, parts: countBy(open.filter(i => i.stage === s), i => i.prop) }));
  const buckets = [["< 1 day", 0, 24], ["1–2 days", 24, 48], ["2–4 days", 48, 96], ["> 4 days", 96, 1e9]];
  const writers = sortedCounts(countBy(open.filter(i => ["Planned", "Writing"].includes(i.stage)), i => i.cw || "No writer"));
  const editors = sortedCounts(open.filter(i => ["Writing Done", "In Production"].includes(i.stage)).flatMap(i => i.gd.length ? i.gd : ["No editor"]).reduce((m, k) => (m[k] = (m[k] || 0) + 1, m), {}));
  const big = OPEN.reduce((a, s) => (open.filter(i => i.stage === s).length > open.filter(i => i.stage === a).length ? s : a), OPEN[0]);
  return `<div class="head"><div><h1>${open.length} pieces in the pipeline; ${open.filter(i => i.stage === big).length} sit at ${esc(big)}</h1>
    <p class="sub">Everything not yet posted, dropped or on hold, as of ${stamp(DB.now)}.</p></div></div>
  <div class="grid2"><section class="card"><h2>Where the work is</h2>${stackedRows(stageRows)}${legend()}</section>
  <section class="card"><h2>How long it has been in its stage</h2><div class="scroll"><table><thead><tr><th>Stage</th>${buckets.map(b => `<th class="num">${b[0]}</th>`).join("")}</tr></thead><tbody>${
    OPEN.map(s => `<tr><td>${s}</td>${buckets.map(([, lo, hi]) => { const n = open.filter(i => i.stage === s).filter(i => { const a = (now - ms(since(i))) / 36e5; return a >= lo && a < hi; }).length; return `<td class="num"${n && lo >= 48 ? ' style="color:var(--bad);font-weight:700"' : ""}>${n || "–"}</td>`; }).join("")}</tr>`).join("")}</tbody></table></div>
    <p class="note">Red: more than two days in the same stage.</p></section></div>
  <div class="grid2"><section class="card"><h2>Writers: pieces to write</h2>${writers.length ? bars(writers.map(([k, v]) => ({ label: k, value: v }))) : '<p class="empty">No open writing.</p>'}</section>
  <section class="card"><h2>Editors: pieces to produce</h2>${editors.length ? bars(editors.map(([k, v]) => ({ label: k, value: v }))) : '<p class="empty">No open production.</p>'}</section></div>
  <section><h2>Needs attention (${att.length})</h2>${att.length ? attnTable(att) : '<p class="empty">Nothing needs attention.</p>'}</section>`;
}

function postedIn(days) { const D = today(), from = days ? addDays(D, 1 - days) : "0000"; return DB.items.filter(i => i.stage === "Posted" && dayKey(i.po) >= from && dayKey(i.po) <= D); }
const rangeSeg = (id, val, opts) => `<div class="seg" id="${id}">${opts.map(([v, l]) => `<button type="button" data-v="${v}" class="${val == v ? "on" : ""}">${l}</button>`).join("")}</div>`;

function vEfficiency() {
  const P = postedIn(S.effRange), clean = P.filter(i => !i.notLive);
  const m = { wh: median(clean.filter(i => i.wh > 0).map(i => i.wh)), qh: median(clean.filter(i => i.qh > 0).map(i => i.qh)), ph: median(clean.filter(i => i.ph > 0).map(i => i.ph)), wa: median(clean.filter(i => i.wa > 0).map(i => i.wa)), pp: median(clean.filter(i => i.pp > 0).map(i => i.pp)) };
  const seg = [["Writing", m.wh, "var(--p1)"], ["Waiting for production", m.qh, "var(--ink2)"], ["Production", m.ph, "var(--p3)"], ["Waiting to post", m.wa, "var(--p2)"]].filter(x => x[1]);
  const tot = seg.reduce((s, x) => s + x[1], 0) || 1;
  const worst = seg.slice().sort((a, b) => b[1] - a[1])[0];
  const fmts = sortedCounts(countBy(clean, i => i.fmt));
  const people = (key, val) => { const g = {}; clean.forEach(i => (key === "gd" ? i.gd : [i.cw]).filter(Boolean).forEach(n => { if (i[val] > 0) (g[n] ||= []).push(i[val]); })); return Object.entries(g).map(([n, a]) => [n, a.length, median(a)]).sort((a, b) => b[1] - a[1]); };
  const covered = clean.filter(i => i.ph > 0 || i.wh > 0).length;
  return `<div class="head"><div><h1>${worst ? `${esc(worst[0])} is the biggest delay: a typical piece spends ${hrs(worst[1])} there` : "Not enough marked stages yet"}</h1>
    <p class="sub">Median working hours per stage, pieces posted ${S.effRange ? "in the last " + S.effRange + " days" : "since the start"}. A typical piece takes ${hrs(m.pp)} from the start of its day to posting.</p></div>
    <div class="ctl">${rangeSeg("effRange", S.effRange, [[7, "7 days"], [30, "30 days"], [0, "All"]])}</div></div>
  <section class="card" style="margin-bottom:28px"><h2>A typical piece, stage by stage</h2>
    <div class="timeline">${seg.map(([l, v, c]) => `<div style="background:${c};width:${(100 * v) / tot}%" data-tip="${esc(l + ": " + hrs(v))}">${(100 * v) / tot > 18 ? esc(l) + " · " + hrs(v) : ""}</div>`).join("")}</div><div class="legend">${seg.map(([l, v, c]) => `<span style="--c:${c}">${esc(l)}: <b>${hrs(v)}</b></span>`).join("")}</div>
    <p class="note">Based on ${covered} of ${P.length} posted pieces where stages were marked as they happened. Bulk-updated pieces are left out.</p></section>
  <div class="grid2"><section class="card"><h2>By format</h2><div class="scroll"><table><thead><tr><th>Format</th><th class="num">Posts</th><th class="num">Writing</th><th class="num">Production</th><th class="num">Wait to post</th><th class="num">Start to post</th></tr></thead><tbody>${
    fmts.map(([f, n]) => { const a = clean.filter(i => i.fmt === f), md = k => hrs(median(a.filter(i => i[k] > 0).map(i => i[k]))); return `<tr><td>${esc(f)}</td><td class="num">${n}</td><td class="num">${md("wh")}</td><td class="num">${md("ph")}</td><td class="num">${md("wa")}</td><td class="num">${md("pp")}</td></tr>`; }).join("")}</tbody></table></div></section>
  <section class="card"><h2>People</h2><div class="scroll"><table><thead><tr><th>Writer</th><th class="num">Pieces</th><th class="num">Median writing</th></tr></thead><tbody>${people("cw", "wh").map(([n, c, v]) => `<tr><td>${esc(n)}</td><td class="num">${c}</td><td class="num">${hrs(v)}</td></tr>`).join("")}</tbody></table>
    <table style="margin-top:16px"><thead><tr><th>Editor</th><th class="num">Pieces</th><th class="num">Median production</th></tr></thead><tbody>${people("gd", "ph").map(([n, c, v]) => `<tr><td>${esc(n)}</td><td class="num">${c}</td><td class="num">${hrs(v)}</td></tr>`).join("")}</tbody></table></div>
    <p class="note">Hours show capacity and flow, not effort. A reel naturally takes longer than an image card.</p></section></div>`;
}

const COMP = [
  ["Post link pasted", "posted", i => !!i.url],
  ["Production Done marked", "posted", i => !!i.pd],
  ["Updated as it happened", "posted", i => !i.notLive],
  ["Planned at huddle or earlier", "created", i => i.plan && i.plan !== "Added during day"],
  ["Script in team storage", "created", i => i.script === "T", i => !!i.script],
  ["Writer and editor assigned", "created", i => i.cw && i.gd.length]
];
function scoreSet(posted, created) {
  return COMP.map(([l, base, ok, inc]) => { const a = (base === "posted" ? posted : created).filter(inc || (() => true)); return { l, n: a.length, v: pct(a.filter(ok).length, a.length) }; });
}
const avg = a => { const v = a.filter(x => x != null); return v.length ? Math.round(v.reduce((s, x) => s + x, 0) / v.length) : null; };

function vCompliance() {
  const D = today(), from = addDays(D, 1 - S.compRange);
  const posted = DB.items.filter(i => i.stage === "Posted" && dayKey(i.po) >= from);
  const created = DB.items.filter(i => i.stage !== "Dropped" && dayKey(i.created) >= from);
  const all = scoreSet(posted, created), score = avg(all.map(x => x.v));
  const byProp = PROPS.map(p => ({ p, s: scoreSet(posted.filter(i => i.prop === p), created.filter(i => i.prop === p)) }));
  const writers = [...new Set(created.map(i => i.cw).filter(Boolean))].map(n => { const a = created.filter(i => i.cw === n), past = a.filter(i => i.stage !== "Planned"); return [n, a.length, pct(past.filter(i => i.ws || i.wd).length, past.length), pct(a.filter(i => i.script === "T").length, a.filter(i => i.script).length)]; }).sort((a, b) => b[1] - a[1]);
  const editors = [...new Set(created.flatMap(i => i.gd))].map(n => { const a = created.filter(i => i.gd.includes(n)), done = a.filter(i => ["Production Done", "Posted"].includes(i.stage)); return [n, a.length, pct(done.filter(i => i.ps).length, done.length), pct(a.filter(i => i.stage === "Posted").filter(i => i.pd).length, a.filter(i => i.stage === "Posted").length)]; }).sort((a, b) => b[1] - a[1]);
  const worst = all.filter(x => x.v != null).sort((a, b) => a.v - b.v)[0];
  return `<div class="head"><div><h1>Board discipline is ${status(score)[1].toLowerCase()} at ${score ?? "–"}%${worst ? `; weakest habit: ${esc(worst.l.toLowerCase())} (${worst.v}%)` : ""}</h1>
    <p class="sub">${posted.length} pieces posted and ${created.length} planned in the last ${S.compRange} days. Good is 90% and above.</p></div>
    <div class="ctl">${rangeSeg("compRange", S.compRange, [[7, "7 days"], [30, "30 days"]])}</div></div>
  <div class="kpis">${all.map(x => kpi(x.v == null ? "–" : x.v + "%", esc(x.l), status(x.v)[1] + ` · ${x.n} pieces`, x.v != null && x.v < 50)).join("")}</div>
  <section class="card" style="margin-bottom:28px"><h2>By property</h2><div class="scroll"><table><thead><tr><th>Property</th><th>Score</th>${COMP.map(c => `<th>${esc(c[0])}</th>`).join("")}</tr></thead><tbody>${
    byProp.map(({ p, s }) => `<tr><td><i class="pdot" style="--c:${pcol(p)}"></i>${esc(p)}</td><td>${chipPct(avg(s.map(x => x.v)))}</td>${s.map(x => `<td>${chipPct(x.v)}</td>`).join("")}</tr>`).join("")}</tbody></table></div></section>
  <div class="grid2"><section class="card"><h2>Writers</h2><div class="scroll"><table><thead><tr><th>Name</th><th class="num">Pieces</th><th>Writing stage marked</th><th>Script in team storage</th></tr></thead><tbody>${writers.map(([n, c, a, b]) => `<tr><td>${esc(n)}</td><td class="num">${c}</td><td>${chipPct(a)}</td><td>${chipPct(b)}</td></tr>`).join("")}</tbody></table></div></section>
  <section class="card"><h2>Editors</h2><div class="scroll"><table><thead><tr><th>Name</th><th class="num">Pieces</th><th>In Production marked</th><th>Production Done marked</th></tr></thead><tbody>${editors.map(([n, c, a, b]) => `<tr><td>${esc(n)}</td><td class="num">${c}</td><td>${chipPct(a)}</td><td>${chipPct(b)}</td></tr>`).join("")}</tbody></table></div></section></div>`;
}

function periods(mode) {
  const keys = new Set(), out = [];
  DB.items.forEach(i => { const k = dayKey(i.po || i.created); if (k) keys.add(mode === "week" ? weekStart(k) : k.slice(0, 7)); });
  [...keys].sort().reverse().forEach(k => out.push(k));
  return out;
}
function weekStart(k) { const d = new Date(k + "T00:00:00Z"), dow = (d.getUTCDay() + 6) % 7; return addDays(k, -dow); }
function range(mode, key) { if (mode === "week") return [key, addDays(key, 6)]; const [y, m] = key.split("-").map(Number); const end = new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); return [key + "-01", end]; }
function prevKey(mode, key) { if (mode === "week") return addDays(key, -7); const [y, m] = key.split("-").map(Number); const d = new Date(Date.UTC(y, m - 2, 1)); return d.toISOString().slice(0, 7); }
function stats(mode, key) {
  const [a, b] = range(mode, key), inR = k => k && k >= a && k <= b;
  const posted = DB.items.filter(i => i.stage === "Posted" && inR(dayKey(i.po)));
  const planned = DB.items.filter(i => i.stage !== "Dropped" && inR(dayKey(i.target)));
  const onTime = planned.filter(i => i.stage === "Posted" && dayKey(i.po) <= dayKey(i.target));
  const created = DB.items.filter(i => i.stage !== "Dropped" && inR(dayKey(i.created)));
  return { a, b, posted, planned, onTime: pct(onTime.length, planned.length), p2p: median(posted.filter(i => !i.notLive && i.pp > 0).map(i => i.pp)), link: pct(posted.filter(i => i.url).length, posted.length), comp: avg(scoreSet(posted, created).map(x => x.v)) };
}
function vReports() {
  const list = periods(S.repMode);
  if (!list.includes(S.repKey)) S.repKey = list[0];
  const cur = stats(S.repMode, S.repKey), prev = stats(S.repMode, prevKey(S.repMode, S.repKey));
  const label = S.repMode === "week" ? `Week of ${shortDay(cur.a)}` : new Date(cur.a + "T00:00:00Z").toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
  const days = []; for (let k = cur.a; k <= cur.b; k = addDays(k, 1)) days.push(k);
  const g = {}; cur.posted.forEach(i => { const k = dayKey(i.po); (g[k] ||= {})[i.prop] = (g[k][i.prop] || 0) + 1; });
  const cnt = f => sortedCounts(countBy(cur.posted, f));
  const top = arr => arr.slice(0, 8).map(([k, v]) => ({ label: k, value: v }));
  const contrib = (f) => sortedCounts(cur.posted.flatMap(f).filter(Boolean).reduce((m, k) => (m[k] = (m[k] || 0) + 1, m), {})).slice(0, 8);
  return `<div class="head"><div><h1>${esc(label)}: ${cur.posted.length} posts${prev.posted.length ? (cur.posted.length === prev.posted.length ? ", level with the previous " + S.repMode : `, ${cur.posted.length > prev.posted.length ? "up" : "down"} from ${prev.posted.length}`) : ""}</h1>
    <p class="sub">${shortDay(cur.a)} to ${shortDay(cur.b)}, compared with the previous ${S.repMode}.</p></div>
    <div class="ctl">${rangeSeg("repMode", S.repMode, [["week", "Weekly"], ["month", "Monthly"]])}
    <label>${S.repMode === "week" ? "Week" : "Month"}<select id="repKey">${list.map(k => `<option value="${k}"${k === S.repKey ? " selected" : ""}>${S.repMode === "week" ? "Week of " + shortDay(k) : new Date(k + "-01T00:00:00Z").toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" })}</option>`).join("")}</select></label>
    <button type="button" class="btn" id="print">Print or save PDF</button></div></div>
  <div class="kpis">${kpi(cur.posted.length, "Posts", delta(cur.posted.length, prev.posted.length))}
    ${kpi(cur.onTime == null ? "–" : cur.onTime + "%", "On time", delta(cur.onTime, prev.onTime, "up", " pts"))}
    ${kpi(hrs(cur.p2p), "Typical start to post", delta(cur.p2p, prev.p2p, "down", " h"))}
    ${kpi(cur.link == null ? "–" : cur.link + "%", "Posts with link", delta(cur.link, prev.link, "up", " pts"))}
    ${kpi(cur.comp == null ? "–" : cur.comp + "%", "Board discipline", delta(cur.comp, prev.comp, "up", " pts"))}</div>
  <section class="card" style="margin-bottom:28px"><h2>Posts per day</h2>${stackCols(days, g)}</section>
  <div class="grid2"><section class="card"><h2>By property</h2>${bars(PROPS.map(p => { const n = cur.posted.filter(i => i.prop === p).length, o = prev.posted.filter(i => i.prop === p).length; return { label: p, value: n, c: pcol(p), dot: true, text: n, tip: `${p}: ${n} (previous ${o})` }; }))}<p class="note">Hover a bar for the previous ${S.repMode}.</p></section>
  <section class="card"><h2>By format</h2>${bars(top(cnt(i => i.fmt)))}</section>
  <section class="card"><h2>By category</h2>${bars(top(cnt(i => i.cat || "Not set")))}</section>
  <section class="card"><h2>Narratives covered</h2>${cnt(i => i.narrative).length ? bars(top(cnt(i => i.narrative))) : '<p class="empty">No narratives were tagged on posted pieces.</p>'}</section>
  <section class="card"><h2>Writers, posts delivered</h2>${bars(contrib(i => [i.cw]).map(([k, v]) => ({ label: k, value: v })))}</section>
  <section class="card"><h2>Editors, posts delivered</h2>${bars(contrib(i => i.gd).map(([k, v]) => ({ label: k, value: v })))}</section></div>`;
}

// post images, loaded after each render
async function hydrate() {
  const cards = [...document.querySelectorAll(".post[data-id]")];
  if (!cards.length || !window.PravaahData.thumbs) return;
  const byId = new Map(DB.items.map(i => [i.id, i]));
  const cache = await window.PravaahData.thumbs(cards.map(c => byId.get(+c.dataset.id)).filter(Boolean));
  cards.forEach(c => { const u = cache.get(+c.dataset.id); const t = c.querySelector(".thumb"); if (u && t && !t.querySelector("img")) { const im = new Image(); im.alt = ""; im.loading = "lazy"; im.src = u; t.prepend(im); t.classList.add("has-img"); } });
}

// ---------- router ----------
const VIEWS = { today: vToday, wall: vWall, pipeline: vPipeline, efficiency: vEfficiency, compliance: vCompliance, reports: vReports };
function render() {
  if (!DB) return;
  const v = VIEWS[location.hash.slice(1)] ? location.hash.slice(1) : "today";
  document.querySelectorAll("#tabs a").forEach(a => a.classList.toggle("on", a.hash === "#" + v));
  $("#main").innerHTML = VIEWS[v]();
  save();
  hydrate();
}
addEventListener("hashchange", () => { render(); scrollTo(0, 0); });
$("#refresh").addEventListener("click", load);
$("#signout").addEventListener("click", () => window.PravaahData.signOut());

const main = $("#main");
main.addEventListener("change", e => {
  const t = e.target, map = { dayPick: "day", wallDay: "wallDay", wallProp: "wallProp", wallPlat: "wallPlat", wallFmt: "wallFmt", repKey: "repKey" };
  if (map[t.id]) { S[map[t.id]] = t.value; render(); }
});
main.addEventListener("input", e => { if (e.target.id === "wallQ") { S.wallQ = e.target.value; clearTimeout(main._q); main._q = setTimeout(() => { render(); const q = $("#wallQ"); q.focus(); q.setSelectionRange(q.value.length, q.value.length); }, 300); } });
main.addEventListener("click", e => {
  const b = e.target.closest(".seg button");
  if (b) { const id = b.parentElement.id, v = b.dataset.v; S[id] = isNaN(+v) ? v : +v; if (id === "repMode") S.repKey = null; render(); return; }
  if (e.target.id === "print") { try { window.print(); } catch (err) {} }
});

// tooltips
const tip = $("#tip");
document.addEventListener("pointermove", e => {
  const t = e.target.closest && e.target.closest("[data-tip]");
  if (!t) { tip.hidden = true; return; }
  tip.textContent = t.dataset.tip; tip.hidden = false;
  const x = Math.min(e.clientX + 14, innerWidth - tip.offsetWidth - 8), y = e.clientY + 16 + tip.offsetHeight > innerHeight ? e.clientY - tip.offsetHeight - 10 : e.clientY + 16;
  tip.style.left = x + "px"; tip.style.top = y + "px";
});

// automatic refresh at the configured hour (IST) while the page is open
setInterval(() => {
  if (!DB || window.PRAVAAH.mode !== "live") return;
  const n = new Date(Date.now() + IST);
  if (n.getUTCHours() === window.PRAVAAH.autoRefreshHourIST && n.getUTCMinutes() === 0) load();
}, 60000);

load();
}
