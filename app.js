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
// Formal stage names for leadership; the Board keeps its working names.
const LABEL = { Planned: "Planned", Writing: "Scripting", "Writing Done": "Scripting Completed", "In Production": "In Production", "Production Done": "Production Completed", Posted: "Published", "On Hold": "On Hold", Dropped: "Cancelled" };
const L = s => LABEL[s] || s;
// Who made it depends on the format: video formats go to video editors, the rest to graphic designers.
const VIDEO = ["Reel", "AI Reel", "Repackage", "OC Package"];
const roleOf = i => (VIDEO.includes(i.fmt) ? "ve" : "gd");
const ROLE = { w: "Writer", gd: "Graphic designer", ve: "Video editor" };
const makerWord = i => (roleOf(i) === "ve" ? "Video edit" : "Design");
const noMaker = i => (roleOf(i) === "ve" ? "No video editor" : "No designer");
const elapsed = h => (h == null || isNaN(h) ? "–" : h < 24 ? hrs(h) : (h / 24).toFixed(1) + " days");
const since = i => ({ Planned: i.created, Writing: i.ws, "Writing Done": i.wd, "In Production": i.ps, "Production Done": i.pd }[i.stage] || i.created);
const owner = i => i.stage === "Production Done" ? "Property Lead (to publish)" : (["Planned", "Writing"].includes(i.stage) ? i.cw : i.gd.join(", ")) || "";
const status = v => (v == null ? ["", "No data"] : v >= 90 ? ["s-good", "Good"] : v >= 70 ? ["s-warn", "Fair"] : v >= 50 ? ["s-serious", "Weak"] : ["s-bad", "Poor"]);
const chipPct = v => { const [c, l] = status(v); return v == null ? '<span class="chip">–</span>' : `<span class="chip ${c}">${v}% · ${l}</span>`; };

// ---------- state ----------
let DB = null;
const S = { trendGrain: "week", effPerson: "", compPerson: "", day: null, wallMode: "day", wallDay: null, wallProp: "", wallPlat: "", wallFmt: "", wallQ: "", effRange: 30, compRange: 7, repMode: "week", repKey: null, repDay: null };
try { Object.assign(S, JSON.parse(localStorage.getItem("pravaah-ui") || "{}"), { day: null, wallDay: null, repDay: null }); } catch (e) {}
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
    $("#signout").hidden = window.PRAVAAH.mode !== "live";
    document.body.classList.remove("locked");
    render();
  } catch (e) {
    if (e instanceof window.PravaahData.NeedPass) { gate(e.message); return; }
    $("#updated").textContent = "Could not load: " + e.message;
    $("#main").innerHTML = `<p class="empty">The dashboard could not read the Content Board: ${esc(e.message)}. Press Refresh now to try again.</p>`;
  } finally { btn.disabled = false; btn.textContent = "Refresh now"; }
}

function gate(msg) {
  document.body.classList.add("locked");
  $("#updated").textContent = "";
  $("#signout").hidden = true;
  $("#main").innerHTML = `<form class="gate" id="gate" autocomplete="off"><h1>Enter the dashboard passcode</h1>
    <input type="password" id="passIn" required autofocus aria-label="Passcode">
    ${msg ? `<p class="miss">${esc(msg)}</p>` : ""}<button class="btn" type="submit">Open dashboard</button></form>`;
  setTimeout(() => { const p = $("#passIn"); if (p) p.focus(); }, 50);
}
document.addEventListener("submit", e => {
  if (e.target.id !== "gate") return;
  e.preventDefault();
  window.PravaahData.setPass($("#passIn").value.trim());
  document.body.classList.remove("locked");
  load();
});

// ---------- small renderers ----------
const kpi = (n, l, d = "", alert = false) => `<div class="kpi${alert ? " alert" : ""}"><div class="n">${n}</div><div class="l">${l}</div>${d ? `<div class="d">${d}</div>` : ""}</div>`;
const legend = () => `<div class="legend">${PROPS.map(p => `<span style="--c:${pcol(p)}">${esc(p)}</span>`).join("")}</div>`;
const delta = (a, b, good = "up", unit = "") => { if (a == null || b == null) return ""; const d = a - b; if (!d) return "same as before"; const better = good === "up" ? d > 0 : d < 0; return `<span class="${better ? "up" : "down"}">${d > 0 ? "▲" : "▼"} ${Math.abs(Math.round(d * 10) / 10)}${unit}</span> vs previous`; };

function stackCols(days, groups) { // days: keys, groups: key -> {prop: n}
  const max = Math.max(1, ...days.map(k => PROPS.reduce((s, p) => s + (groups[k]?.[p] || 0), 0)));
  const step = days.length > 16 ? Math.ceil(days.length / 10) : 1;
  return `<div class="cols">${days.map(k => {
    const g = groups[k] || {}, tot = PROPS.reduce((s, p) => s + (g[p] || 0), 0);
    const tip = `${dayLabel(k)}: ${tot} published` + PROPS.filter(p => g[p]).map(p => ` · ${p} ${g[p]}`).join("");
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

const urlsOf = t => (t || "").match(/https?:\/\/[^\s,;]+/g) || [];
const platName = u => /instagram\.com/i.test(u) ? "Instagram" : /facebook\.com|fb\.watch/i.test(u) ? "Facebook" : /(twitter|x)\.com/i.test(u) ? "X" : /youtu/i.test(u) ? "YouTube" : "Link";
const igCode = u => ((u || "").match(/instagram\.com\/(?:[^/]+\/)?(?:p|reel|reels|tv)\/([A-Za-z0-9_-]+)/) || [])[1];
function postCard(i) {
  const fmt = esc(i.fmt), plats = i.platforms.join(" · ") || "Platform unknown", ig = urlsOf(i.link).map(igCode).find(Boolean);
  const href = i.url || (window.PRAVAAH.live.site + "/Lists/Content%20Board/DispForm.aspx?ID=" + i.id);
  const cal = i.po && i.created ? (ms(i.po) - ms(i.created)) / 36e5 : null;
  const work = !i.notLive && i.pp > 0 ? hrs(i.pp) + " working" : "";
  const parts = [["Scripting", i.wh], ["Awaiting production", i.qh], ["Production", i.ph], ["Awaiting publishing", i.wa]].filter(x => x[1] > 0).map(([l, v]) => l + " " + hrs(v)).join(" · ");
  const tip = "Planned " + (i.created ? stamp(new Date(ms(i.created))) : "–") + " → Published " + (i.po ? stamp(new Date(ms(i.po))) : "–") + (parts ? " | " + parts : "") + (i.notLive ? " | Stages were updated in bulk, so stage hours are approximate" : "");
  return `<a class="post" data-id="${i.id}" href="${esc(href)}" target="_blank" rel="noopener">
    <div class="thumb${ig ? " ig" : ""}" style="--c:${pcol(i.prop)}">${ig ? `<iframe src="https://www.instagram.com/p/${ig}/embed/" loading="lazy" scrolling="no" tabindex="-1" title="${esc(i.title)}"></iframe>` : i.thumb ? `<img src="${esc(i.thumb)}" alt="" loading="lazy">` : ""}<span class="fmt">${fmt}</span>${ig ? "" : `<span class="tt">${esc(i.title)}</span>`}</div>
    <div class="ptitle">${esc(i.title)}</div>
    <div class="meta"><span><b>${esc(i.prop)}</b> · ${i.po ? timeLabel(i.po) : ""} · ${esc(plats)}</span>
    <dl class="who"><dt>Script</dt><dd>${esc(i.cw || "–")}</dd><dt>${makerWord(i)}</dt><dd>${esc(i.gd.join(", ") || "–")}</dd></dl>
    <span class="p2p" data-tip="${esc(tip)}">Plan to publish <b>${elapsed(cal)}</b>${work ? ` · ${work}` : ""}</span>
    ${i.url ? '<span class="go">Open post ↗</span>' : '<span class="miss">Post link missing</span>'}</div></a>`;
}

function attention(D) {
  const now = nowMs();
  return DB.items.filter(isOpen).map(i => {
    const age = (now - ms(since(i))) / 36e5, t = dayKey(i.target);
    const why = [];
    if (t && t < D) why.push(["s-bad", "Overdue since " + shortDay(t)]);
    if (age > 24 && i.stage !== "Planned") why.push(["s-serious", L(i.stage) + " for " + ago(age)]);
    if (!i.cw || !i.gd.length) why.push(["s-warn", !i.cw ? "No writer" : noMaker(i)]);
    return { i, age, why };
  }).filter(x => x.why.length).sort((a, b) => b.why.length - a.why.length || b.age - a.age);
}
const attnTable = list => `<div class="scroll"><table><thead><tr><th>Piece</th><th>Property</th><th>Stage</th><th>Owner now</th><th>Why</th></tr></thead><tbody>${
  list.map(({ i, why }) => `<tr><td><a href="${esc(window.PRAVAAH.live.site)}/Lists/Content%20Board/DispForm.aspx?ID=${i.id}" target="_blank" rel="noopener">${esc(i.title)}</a><br><small>${esc(i.cid)}</small></td><td><i class="pdot" style="--c:${pcol(i.prop)}"></i>${esc(i.prop)}</td><td>${esc(L(i.stage))}</td><td>${esc(owner(i) || "–")}</td><td>${why.map(([c, l]) => `<span class="chip ${c}">${esc(l)}</span>`).join(" ")}</td></tr>`).join("")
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
  const head = `${posted.length} published on ${dayLabel(D)}`;
  return `<div class="head"><div><h1>${esc(head)}</h1><p class="sub">${planned.length} planned for the day · ${overdue.length} overdue · ${noLink.length} published pieces have no link</p></div>
    <div class="ctl"><label>Day<input type="date" id="dayPick" value="${D}" max="${today()}"></label></div></div>
  <div class="kpis">${kpi(posted.length, "Published on " + shortDay(D), posted.filter(i => !i.url).length ? `${posted.filter(i => !i.url).length} without link` : "All with links")}
    ${kpi(planned.length ? pct(onTime.length, planned.length) + "%" : "–", "On time", `${onTime.length} of ${planned.length} planned`)}
    ${kpi(overdue.length, "Overdue now", "Past target, not published", overdue.length > 10)}
    ${kpi(waiting.length, "Finished, not published", "At Production Completed", waiting.length > 10)}
    ${kpi(noLink.length, "Published without link", "All time", noLink.length > 10)}</div>
  <div class="props">${PROPS.map(p => { const pl = planned.filter(i => i.prop === p), po = posted.filter(i => i.prop === p), ot = onTime.filter(i => i.prop === p), op = DB.items.filter(i => i.prop === p && isOpen(i));
    return `<div class="prop" style="--c:${pcol(p)}"><h3>${esc(p)}</h3><div class="n">${po.length} <small>published</small></div>
      <div class="meter"><i style="width:${pl.length ? (100 * ot.length) / pl.length : 0}%"></i></div>
      <div class="note">${ot.length} of ${pl.length} planned delivered on time · ${op.length} in pipeline · ${op.filter(i => dayKey(i.target) < D).length} overdue</div></div>`; }).join("")}</div>
  <div class="grid2"><section class="card"><h2>Published per day, last 14 days</h2>${stackCols(days, g)}</section>
    <section class="card"><h2>Published on ${esc(shortDay(D))}</h2>${posted.length ? `<div class="wall" style="grid-template-columns:repeat(auto-fill,minmax(150px,1fr))">${posted.slice(0, 6).map(postCard).join("")}</div>${posted.length > 6 ? `<p class="note"><a href="#wall">See all ${posted.length} on the content wall</a></p>` : ""}` : '<p class="empty">Nothing marked Published on this day yet.</p>'}</section></div>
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
  const stageRows = OPEN.map(s => ({ label: L(s), parts: countBy(open.filter(i => i.stage === s), i => i.prop) }));
  const buckets = [["< 1 day", 0, 24], ["1–2 days", 24, 48], ["2–4 days", 48, 96], ["> 4 days", 96, 1e9]];
  const writers = sortedCounts(countBy(open.filter(i => ["Planned", "Writing"].includes(i.stage)), i => i.cw || "No writer"));
  const queue = r => sortedCounts(open.filter(i => ["Writing Done", "In Production"].includes(i.stage) && roleOf(i) === r).flatMap(i => i.gd.length ? i.gd : [noMaker(i)]).reduce((m, k) => (m[k] = (m[k] || 0) + 1, m), {}));
  const gdq = queue("gd"), veq = queue("ve");
  const big = OPEN.reduce((a, s) => (open.filter(i => i.stage === s).length > open.filter(i => i.stage === a).length ? s : a), OPEN[0]);
  return `<div class="head"><div><h1>${open.length} pieces in the pipeline; ${open.filter(i => i.stage === big).length} sit at ${esc(L(big))}</h1>
    <p class="sub">Everything not yet published, cancelled or on hold, as of ${stamp(DB.now)}.</p></div></div>
  <div class="grid2"><section class="card"><h2>Where the work is</h2>${stackedRows(stageRows)}${legend()}</section>
  <section class="card"><h2>How long it has been in its stage</h2><div class="scroll"><table><thead><tr><th>Stage</th>${buckets.map(b => `<th class="num">${b[0]}</th>`).join("")}</tr></thead><tbody>${
    OPEN.map(s => `<tr><td>${esc(L(s))}</td>${buckets.map(([, lo, hi]) => { const n = open.filter(i => i.stage === s).filter(i => { const a = (now - ms(since(i))) / 36e5; return a >= lo && a < hi; }).length; return `<td class="num"${n && lo >= 48 ? ' style="color:var(--bad);font-weight:700"' : ""}>${n || "–"}</td>`; }).join("")}</tr>`).join("")}</tbody></table></div>
    <p class="note">Red: more than two days in the same stage.</p></section></div>
  <div class="grid3"><section class="card"><h2>Writers: pieces to script</h2>${writers.length ? bars(writers.map(([k, v]) => ({ label: k, value: v }))) : '<p class="empty">No open scripting.</p>'}</section>
  <section class="card"><h2>Graphic designers: pieces to design</h2>${gdq.length ? bars(gdq.map(([k, v]) => ({ label: k, value: v }))) : '<p class="empty">No open design work.</p>'}<p class="note">Image cards, carousels and other static formats.</p></section>
  <section class="card"><h2>Video editors: pieces to edit</h2>${veq.length ? bars(veq.map(([k, v]) => ({ label: k, value: v }))) : '<p class="empty">No open video work.</p>'}<p class="note">Reels, AI reels, repackages and OC packages.</p></section></div>
  <section><h2>Needs attention (${att.length})</h2>${att.length ? attnTable(att) : '<p class="empty">Nothing needs attention.</p>'}</section>`;
}

function postedIn(days) { const D = today(), from = days ? addDays(D, 1 - days) : "0000"; return DB.items.filter(i => i.stage === "Posted" && dayKey(i.po) >= from && dayKey(i.po) <= D); }
const rangeSeg = (id, val, opts) => `<div class="seg" id="${id}">${opts.map(([v, l]) => `<button type="button" data-v="${v}" class="${val == v ? "on" : ""}">${l}</button>`).join("")}</div>`;

function vEfficiency() {
  const P = postedIn(S.effRange), clean = P.filter(i => !i.notLive);
  const m = { wh: median(clean.filter(i => i.wh > 0).map(i => i.wh)), qh: median(clean.filter(i => i.qh > 0).map(i => i.qh)), ph: median(clean.filter(i => i.ph > 0).map(i => i.ph)), wa: median(clean.filter(i => i.wa > 0).map(i => i.wa)), pp: median(clean.filter(i => i.pp > 0).map(i => i.pp)) };
  const seg = [["Scripting", m.wh, "var(--p1)"], ["Awaiting production", m.qh, "var(--ink2)"], ["Production", m.ph, "var(--p3)"], ["Awaiting publishing", m.wa, "var(--p2)"]].filter(x => x[1]);
  const tot = seg.reduce((s, x) => s + x[1], 0) || 1;
  const worst = seg.slice().sort((a, b) => b[1] - a[1])[0];
  const fmts = sortedCounts(countBy(clean, i => i.fmt));
  const people = (key, val, r) => { const g = {}; clean.filter(i => !r || roleOf(i) === r).forEach(i => (key === "gd" ? i.gd : [i.cw]).filter(Boolean).forEach(n => { if (i[val] > 0) (g[n] ||= []).push(i[val]); })); return Object.entries(g).map(([n, a]) => [n, a.length, median(a)]).sort((a, b) => b[1] - a[1]); };
  const ptable = (title, col, rows, r) => `<table style="margin-top:16px"><thead><tr><th>${title}</th><th class="num">Pieces</th><th class="num">${col}</th></tr></thead><tbody>${rows.length ? rows.map(([n, c, v]) => `<tr><td>${pbtn(n, r)}</td><td class="num">${c}</td><td class="num">${hrs(v)}</td></tr>`).join("") : '<tr><td colspan="3" class="empty">No marked pieces yet.</td></tr>'}</tbody></table>`;
  const covered = clean.filter(i => i.ph > 0 || i.wh > 0).length;
  return `<div class="head"><div><h1>${worst ? `${esc(worst[0])} is the biggest delay: a typical piece spends ${hrs(worst[1])} there` : "Not enough marked stages yet"}</h1>
    <p class="sub">Median working hours per stage, pieces published ${S.effRange ? "in the last " + S.effRange + " days" : "since the start"}. A typical piece takes ${hrs(m.pp)} from plan to publishing.</p></div>
    <div class="ctl">${rangeSeg("effRange", S.effRange, [[7, "7 days"], [30, "30 days"], [0, "All"]])}</div></div>
  <section class="card" style="margin-bottom:28px"><h2>A typical piece, stage by stage</h2>
    <div class="timeline">${seg.map(([l, v, c]) => `<div style="background:${c};width:${(100 * v) / tot}%" data-tip="${esc(l + ": " + hrs(v))}">${(100 * v) / tot > 18 ? esc(l) + " · " + hrs(v) : ""}</div>`).join("")}</div><div class="legend">${seg.map(([l, v, c]) => `<span style="--c:${c}">${esc(l)}: <b>${hrs(v)}</b></span>`).join("")}</div>
    <p class="note">Based on ${covered} of ${P.length} published pieces where stages were marked as they happened. Bulk-updated pieces are left out.</p></section>
  <div class="grid2"><section class="card"><h2>By format</h2><div class="scroll"><table><thead><tr><th>Format</th><th class="num">Posts</th><th class="num">Scripting</th><th class="num">Production</th><th class="num">Awaiting publishing</th><th class="num">Plan to publish</th></tr></thead><tbody>${
    fmts.map(([f, n]) => { const a = clean.filter(i => i.fmt === f), md = k => hrs(median(a.filter(i => i[k] > 0).map(i => i[k]))); return `<tr><td>${esc(f)}</td><td class="num">${n}</td><td class="num">${md("wh")}</td><td class="num">${md("ph")}</td><td class="num">${md("wa")}</td><td class="num">${md("pp")}</td></tr>`; }).join("")}</tbody></table></div></section>
  <section class="card"><h2>People</h2><div class="scroll">${ptable("Writer", "Median scripting", people("cw", "wh"), "w")}${ptable("Graphic designer", "Median production", people("gd", "ph", "gd"), "gd")}${ptable("Video editor", "Median production", people("gd", "ph", "ve"), "ve")}</div>
    <p class="note">Designers and video editors are compared only with their own group, because a reel naturally takes longer than an image card. Hours show flow, not effort.</p></section></div>
  ${effTrend()}`;
}

const COMP = [
  ["Post link pasted", "posted", i => !!i.url],
  ["Production Completed marked", "posted", i => !!i.pd],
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
  const makers = r => [...new Set(created.filter(i => roleOf(i) === r).flatMap(i => i.gd))].map(n => { const a = created.filter(i => roleOf(i) === r && i.gd.includes(n)), done = a.filter(i => ["Production Done", "Posted"].includes(i.stage)); return [n, a.length, pct(done.filter(i => i.ps).length, done.length), pct(a.filter(i => i.stage === "Posted").filter(i => i.pd).length, a.filter(i => i.stage === "Posted").length)]; }).sort((a, b) => b[1] - a[1]);
  const worst = all.filter(x => x.v != null).sort((a, b) => a.v - b.v)[0];
  return `<div class="head"><div><h1>Board discipline is ${status(score)[1].toLowerCase()} at ${score ?? "–"}%${worst ? `; weakest habit: ${esc(worst.l.toLowerCase())} (${worst.v}%)` : ""}</h1>
    <p class="sub">${posted.length} pieces published and ${created.length} planned in the last ${S.compRange} days. Good is 90% and above.</p></div>
    <div class="ctl">${rangeSeg("compRange", S.compRange, [[7, "7 days"], [30, "30 days"]])}</div></div>
  <div class="kpis">${all.map(x => kpi(x.v == null ? "–" : x.v + "%", esc(x.l), status(x.v)[1] + ` · ${x.n} pieces`, x.v != null && x.v < 50)).join("")}</div>
  <section class="card" style="margin-bottom:28px"><h2>By property</h2><div class="scroll"><table><thead><tr><th>Property</th><th>Score</th>${COMP.map(c => `<th>${esc(c[0])}</th>`).join("")}</tr></thead><tbody>${
    byProp.map(({ p, s }) => `<tr><td><i class="pdot" style="--c:${pcol(p)}"></i>${esc(p)}</td><td>${chipPct(avg(s.map(x => x.v)))}</td>${s.map(x => `<td>${chipPct(x.v)}</td>`).join("")}</tr>`).join("")}</tbody></table></div></section>
  <div class="grid2"><section class="card"><h2>Writers</h2><div class="scroll"><table><thead><tr><th>Name</th><th class="num">Pieces</th><th>Scripting marked</th><th>Script in team storage</th></tr></thead><tbody>${writers.map(([n, c, a, b]) => `<tr><td>${pbtn(n, "w")}</td><td class="num">${c}</td><td>${chipPct(a)}</td><td>${chipPct(b)}</td></tr>`).join("")}</tbody></table></div></section>
  ${["gd", "ve"].map(r => `<section class="card"><h2>${r === "gd" ? "Graphic designers" : "Video editors"}</h2><div class="scroll"><table><thead><tr><th>Name</th><th class="num">Pieces</th><th>In Production marked</th><th>Production Completed marked</th></tr></thead><tbody>${makers(r).map(([n, c, a, b]) => `<tr><td>${pbtn(n, r)}</td><td class="num">${c}</td><td>${chipPct(a)}</td><td>${chipPct(b)}</td></tr>`).join("") || '<tr><td colspan="4" class="empty">No pieces in this period.</td></tr>'}</tbody></table></div></section>`).join("")}</div>
  ${compTrend()}`;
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

// ---------- person panel ----------
const pbtn = (n, r, a = "", b = "") => `<button type="button" class="pname" data-p="${esc(n)}" data-r="${r}" data-a="${a}" data-b="${b}">${esc(n)}</button>`;
const wDoneOf = i => i.wd || (!["Planned", "Writing"].includes(i.stage) ? (i.ps || i.pd || i.po) : null);
const mDoneOf = i => i.pd || (i.stage === "Posted" ? i.po : null);
function openPerson(n, r, a, b) {
  const D = today(); a = a || addDays(D, -29); b = b || D;
  const mine = DB.items.filter(i => i.stage !== "Dropped" && (r === "w" ? i.cw === n : roleOf(i) === r && i.gd.includes(n)));
  const active = r === "w" ? ["Planned", "Writing"] : ["Writing Done", "In Production"];
  const now = mine.filter(i => active.includes(i.stage) && i.stage !== "On Hold");
  const upcoming = r === "w" ? [] : mine.filter(i => ["Planned", "Writing"].includes(i.stage));
  const doneOf = r === "w" ? wDoneOf : mDoneOf;
  const done = mine.filter(i => { const k = dayKey(doneOf(i)); return k && k >= a && k <= b; }).sort((x, y) => ms(doneOf(y)) - ms(doneOf(x)));
  const hold = mine.filter(i => i.stage === "On Hold");
  const late = now.filter(i => dayKey(i.target) && dayKey(i.target) < D);
  const hk = r === "w" ? "wh" : "ph";
  const row = (i, kind) => {
    const href = i.url || (window.PRAVAAH.live.site + "/Lists/Content%20Board/DispForm.aspx?ID=" + i.id);
    const t = dayKey(i.target), overdue = kind !== "done" && t && t < D;
    const days = overdue ? Math.round((Date.parse(D) - Date.parse(t)) / 864e5) : 0;
    const when = kind === "done" ? `${r === "w" ? "Scripted" : "Produced"} ${stamp(new Date(ms(doneOf(i))))}` : t ? `Due ${shortDay(t)}` : "No target date";
    const hasPv = i.stage === "Posted" && urlsOf(i.link).some(igCode);
    return `<li class="pr${hasPv ? " wpv" : ""}">${hasPv ? preview(i, true) : `<i class="pdot" style="--c:${pcol(i.prop)}"></i>`}<div><a href="${esc(href)}" target="_blank" rel="noopener">${esc(i.title)}</a>
      <p>${esc(i.prop)} · ${esc(i.fmt)} · ${esc(i.cid)}</p>
      <p><span class="chip">${esc(L(i.stage))}</span> ${when}${overdue ? ` <span class="chip s-bad">Overdue ${days} ${days === 1 ? "day" : "days"}</span>` : ""}${kind === "done" && i[hk] > 0 && !i.notLive ? ` · ${hrs(i[hk])} working` : ""}${i.stage === "Posted" && i.url ? ' · <a href="' + esc(i.url) + '" target="_blank" rel="noopener">Open post ↗</a>' : ""}</p></div></li>`;
  };
  const sec = (title, list, kind, empty) => `<h3>${title} <span>${list.length}</span></h3>${list.length ? `<ul class="pl">${list.map(i => row(i, kind)).join("")}</ul>` : `<p class="empty">${empty}</p>`}`;
  const period = a === b ? "on " + shortDay(a) : `${shortDay(a)} to ${shortDay(b)}`;
  const d = $("#drawer");
  d.innerHTML = `<div class="dw" role="dialog" aria-label="${esc(n)}"><button type="button" class="dwx" aria-label="Close">×</button>
    <h2>${esc(n)}</h2><p class="sub">${ROLE[r]}</p>
    <div class="dws"><span><b>${done.length}</b> completed ${period}</span><span><b>${now.length}</b> in progress</span>${late.length ? `<span class="bad"><b>${late.length}</b> overdue</span>` : ""}</div>
    ${sec("Completed " + period, done, "done", "Nothing completed in this period.")}
    ${sec("In progress now", now.sort((x, y) => (dayKey(x.target) || "9") < (dayKey(y.target) || "9") ? -1 : 1), "open", "Nothing in progress right now.")}
    ${r === "w" ? "" : sec("Coming up (still being scripted)", upcoming, "open", "Nothing waiting on the writers.")}
    ${hold.length ? sec("On hold", hold, "open", "") : ""}</div>`;
  d.hidden = false; document.body.classList.add("dwopen");
  d.querySelector(".dwx").focus();
}
function closePerson() { const d = $("#drawer"); d.hidden = true; d.innerHTML = ""; document.body.classList.remove("dwopen"); }
document.addEventListener("click", e => {
  const p = e.target.closest(".pname");
  if (p) { openPerson(p.dataset.p, p.dataset.r, p.dataset.a, p.dataset.b); return; }
  if (e.target.closest(".dwx") || e.target.id === "drawer") closePerson();
});
document.addEventListener("keydown", e => { if (e.key === "Escape" && !$("#drawer").hidden) closePerson(); });

// ---------- team workload (reports) ----------
function workload(a, b, label) {
  const inR = k => k && k >= a && k <= b, D = today();
  const live = DB.items.filter(i => i.stage !== "Dropped");
  const people = { w: {}, gd: {}, ve: {} };
  const get = (r, n) => (people[r][n] ||= { n, done: 0, open: 0, late: 0, h: 0 });
  live.forEach(i => {
    // writer: scripting finished in the period
    const wDone = i.wd || ((i.ps || i.pd || i.po) && i.stage !== "Planned" && i.stage !== "Writing" ? (i.ps || i.pd || i.po) : null);
    if (i.cw && inR(dayKey(wDone))) { const p = get("w", i.cw); p.done++; if (i.wh > 0 && !i.notLive) p.h += i.wh; }
    if (i.cw && ["Planned", "Writing"].includes(i.stage)) { const p = get("w", i.cw); p.open++; if (dayKey(i.target) && dayKey(i.target) < D) p.late++; }
    // designer / video editor: production finished in the period
    const r = roleOf(i), mDone = i.pd || (i.stage === "Posted" ? i.po : null);
    i.gd.forEach(n => {
      if (inR(dayKey(mDone))) { const p = get(r, n); p.done++; if (i.ph > 0 && !i.notLive) p.h += i.ph / i.gd.length; }
      if (["Writing Done", "In Production"].includes(i.stage)) { const p = get(r, n); p.open++; if (dayKey(i.target) && dayKey(i.target) < D) p.late++; }
    });
  });
  const block = (r, title, verb) => {
    const list = Object.values(people[r]).filter(p => p.done || p.open).sort((x, y) => y.done - x.done || y.open - x.open);
    if (!list.length) return `<section class="card"><h2>${title}</h2><p class="empty">No ${verb} work in this period.</p></section>`;
    const max = Math.max(1, ...list.map(p => p.done + p.open));
    return `<section class="card"><h2>${title}</h2>
      <div class="wl">${list.map(p => { const tip = `${p.n}: ${p.done} completed ${label}, ${hrs(p.h)} working; ${p.open} in progress now${p.late ? `, ${p.late} overdue` : ""}`;
        return `<div class="wlr" data-tip="${esc(tip)}"><span class="wn">${pbtn(p.n, r, a, b)}</span><span class="wt">${p.done ? `<i class="wd" style="width:${(100 * p.done) / max}%"></i>` : ""}${p.open - p.late ? `<i class="wo" style="width:${(100 * (p.open - p.late)) / max}%"></i>` : ""}${p.late ? `<i class="wlt" style="width:${(100 * p.late) / max}%"></i>` : ""}</span><span class="wv"><b>${p.done}</b> done · ${p.open} open${p.h ? ` · ${hrs(p.h)}` : ""}</span></div>`; }).join("")}</div></section>`;
  };
  return `<section class="wlsec"><div class="head" style="margin-bottom:10px"><div><h2 style="font-size:24px">Team workload</h2></div>
    <div class="legend"><span style="--c:var(--p4)">Completed</span><span style="--c:var(--p1)">In progress</span><span style="--c:var(--bad)">In progress, overdue</span></div></div>
    <div class="grid3">${block("w", "Writers", "scripting")}${block("gd", "Graphic designers", "design")}${block("ve", "Video editors", "video")}</div></section>`;
}

// ---------- daily report ----------
function preview(i, small) {
  const ig = urlsOf(i.link).map(igCode).find(Boolean);
  const href = i.url || (window.PRAVAAH.live.site + "/Lists/Content%20Board/DispForm.aspx?ID=" + i.id);
  const inner = ig ? `<iframe src="https://www.instagram.com/p/${ig}/embed/" loading="lazy" scrolling="no" title="${esc(i.title)}" tabindex="-1"></iframe>`
    : `<span class="tt">${esc(i.title)}</span>`;
  return `<a class="pv${ig ? " ig" : ""}${small ? " sm" : ""}" data-id="${i.id}" href="${esc(href)}" target="_blank" rel="noopener" style="--c:${pcol(i.prop)}">${inner}<span class="fmt">${esc(i.fmt)}</span></a>`;
}
function vDaily() {
  const D = S.repDay || today();
  const pub = DB.items.filter(i => i.stage === "Posted" && dayKey(i.po) === D).sort((a, b) => ms(a.po) - ms(b.po));
  const planned = DB.items.filter(i => dayKey(i.target) === D && i.stage !== "Dropped");
  const onTime = planned.filter(i => i.stage === "Posted" && dayKey(i.po) <= D);
  const p2p = median(pub.filter(i => !i.notLive && i.pp > 0).map(i => i.pp));
  const rows = pub.map(i => { const cal = i.created ? (ms(i.po) - ms(i.created)) / 36e5 : null, links = urlsOf(i.link);
    return `<article class="drow">${preview(i)}
      <div class="dmain"><h3>${esc(i.title)}</h3>
        <p class="dmeta"><span><i class="pdot" style="--c:${pcol(i.prop)}"></i>${esc(i.prop)}</span><span>${esc(i.fmt)}</span><span>Published ${timeLabel(i.po)}</span><span>${esc(i.cid)}</span></p>
        <dl class="who"><dt>Script</dt><dd>${esc(i.cw || "–")}</dd><dt>${makerWord(i)}</dt><dd>${esc(i.gd.join(", ") || "–")}</dd><dt>Plan to publish</dt><dd><b>${elapsed(cal)}</b>${!i.notLive && i.pp > 0 ? ` · ${hrs(i.pp)} working` : ""} <span class="muted">(planned ${i.created ? stamp(new Date(ms(i.created))) : "–"}, published ${stamp(new Date(ms(i.po)))})</span></dd>
          <dt>Time by stage</dt><dd>${(() => { const st = [["Scripting", i.wh], ["Awaiting production", i.qh], ["Production", i.ph], ["Awaiting publishing", i.wa]].filter(x => x[1] > 0); return st.length ? `<span class="stg">${st.map(([l, v]) => `<span>${l} <b>${hrs(v)}</b></span>`).join("")}</span>` + (i.notLive ? ' <span class="muted">(stages updated in bulk, approximate)</span>' : "") : '<span class="muted">Stages not marked as they happened</span>'; })()}</dd></dl>
        <p class="dlinks">${links.length ? links.map(u => `<a href="${esc(u)}" target="_blank" rel="noopener">Open on ${platName(u)} ↗</a>`).join("") : '<span class="miss">Post link missing</span>'}</p></div></article>`; }).join("");
  return `<div class="head"><div><h1>Daily report · ${esc(dayLabel(D))}: ${pub.length} published</h1>
    <p class="sub">${PROPS.map(p => `${esc(p)} ${pub.filter(i => i.prop === p).length}`).join(" · ")}</p></div>
    <div class="ctl">${rangeSeg("repMode", S.repMode, [["day", "Daily"], ["week", "Weekly"], ["month", "Monthly"]])}
    <label>Day<input type="date" id="repDay" value="${D}" max="${today()}"></label>
    <button type="button" class="btn" id="print">Print or save PDF</button></div></div>
  ${workload(D, D, "on " + shortDay(D))}
  <h2 style="font-size:24px;margin-top:8px">Published pieces</h2>
  <div class="kpis">${kpi(pub.length, "Published")}
    ${kpi(planned.length ? pct(onTime.length, planned.length) + "%" : "–", "On time", `${onTime.length} of ${planned.length} planned`)}
    ${kpi(pub.length ? pub.filter(i => i.url).length + " of " + pub.length : "–", "With post link", pub.some(i => !i.url) ? "Some links missing" : "")}
    ${kpi(hrs(p2p), "Typical plan to publish", "Working hours")}
</div>
  <section class="daily">${rows || '<p class="empty">Nothing was published on this day.</p>'}</section>`;
}

function vReports() {
  if (S.repMode === "day") return vDaily();
  const list = periods(S.repMode);
  if (!list.includes(S.repKey)) S.repKey = list[0];
  const cur = stats(S.repMode, S.repKey), prev = stats(S.repMode, prevKey(S.repMode, S.repKey));
  const label = S.repMode === "week" ? `Week of ${shortDay(cur.a)}` : new Date(cur.a + "T00:00:00Z").toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" });
  const days = []; for (let k = cur.a; k <= cur.b; k = addDays(k, 1)) days.push(k);
  const g = {}; cur.posted.forEach(i => { const k = dayKey(i.po); (g[k] ||= {})[i.prop] = (g[k][i.prop] || 0) + 1; });
  const cnt = f => sortedCounts(countBy(cur.posted, f));
  const top = arr => arr.slice(0, 8).map(([k, v]) => ({ label: k, value: v }));
  const contrib = (f) => sortedCounts(cur.posted.flatMap(f).filter(Boolean).reduce((m, k) => (m[k] = (m[k] || 0) + 1, m), {})).slice(0, 8);
  return `<div class="head"><div><h1>${esc(label)}: ${cur.posted.length} published${prev.posted.length ? (cur.posted.length === prev.posted.length ? ", level with the previous " + S.repMode : `, ${cur.posted.length > prev.posted.length ? "up" : "down"} from ${prev.posted.length}`) : ""}</h1>
    <p class="sub">${shortDay(cur.a)} to ${shortDay(cur.b)}, compared with the previous ${S.repMode}.</p></div>
    <div class="ctl">${rangeSeg("repMode", S.repMode, [["day", "Daily"], ["week", "Weekly"], ["month", "Monthly"]])}
    <label>${S.repMode === "week" ? "Week" : "Month"}<select id="repKey">${list.map(k => `<option value="${k}"${k === S.repKey ? " selected" : ""}>${S.repMode === "week" ? "Week of " + shortDay(k) : new Date(k + "-01T00:00:00Z").toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" })}</option>`).join("")}</select></label>
    <button type="button" class="btn" id="print">Print or save PDF</button></div></div>
  ${workload(cur.a, cur.b, S.repMode === "week" ? "this week" : "this month")}
  <h2 style="font-size:24px;margin-top:8px">Published pieces</h2>
  <div class="kpis">${kpi(cur.posted.length, "Published", delta(cur.posted.length, prev.posted.length))}
    ${kpi(cur.onTime == null ? "–" : cur.onTime + "%", "On time", delta(cur.onTime, prev.onTime, "up", " pts"))}
    ${kpi(hrs(cur.p2p), "Typical plan to publish", delta(cur.p2p, prev.p2p, "down", " h"))}
    ${kpi(cur.link == null ? "–" : cur.link + "%", "Published with link", delta(cur.link, prev.link, "up", " pts"))}
    ${kpi(cur.comp == null ? "–" : cur.comp + "%", "Board discipline", delta(cur.comp, prev.comp, "up", " pts"))}</div>
  <section class="card" style="margin-bottom:28px"><h2>Published per day</h2>${stackCols(days, g)}</section>
  <div class="grid2"><section class="card"><h2>By property</h2>${bars(PROPS.map(p => { const n = cur.posted.filter(i => i.prop === p).length, o = prev.posted.filter(i => i.prop === p).length; return { label: p, value: n, c: pcol(p), dot: true, text: n, tip: `${p}: ${n} (previous ${o})` }; }))}<p class="note">Hover a bar for the previous ${S.repMode}.</p></section>
  <section class="card"><h2>By format</h2>${bars(top(cnt(i => i.fmt)))}</section>
  <section class="card"><h2>By category</h2>${bars(top(cnt(i => i.cat || "Not set")))}</section>
  <section class="card"><h2>Narratives covered</h2>${cnt(i => i.narrative).length ? bars(top(cnt(i => i.narrative))) : '<p class="empty">No narratives were tagged on published pieces.</p>'}</section>
  <section class="card"><h2>Writers, pieces published</h2>${bars(contrib(i => [i.cw]).map(([k, v]) => ({ label: k, value: v })))}</section>
  <section class="card"><h2>Graphic designers, pieces published</h2>${bars(contrib(i => roleOf(i) === "gd" ? i.gd : []).map(([k, v]) => ({ label: k, value: v })))}</section>
  <section class="card"><h2>Video editors, pieces published</h2>${bars(contrib(i => roleOf(i) === "ve" ? i.gd : []).map(([k, v]) => ({ label: k, value: v })))}</section></div>`;
}


// ---------- trends ----------
function trendBuckets() {
  const D = today(), dated = DB.items.map(i => dayKey(i.po) || dayKey(i.created)).filter(Boolean).sort(), first = dated[0] || D;
  if (S.trendGrain === "day") { const start = [addDays(D, -20), first].sort()[1]; const out = []; for (let k = start; k <= D; k = addDays(k, 1)) out.push({ label: shortDay(k), a: k, b: k }); return out; }
  const start = [addDays(weekStart(D), -49), weekStart(first)].sort()[1]; const out = [];
  for (let k = start; k <= D; k = addDays(k, 7)) out.push({ label: shortDay(k), a: k, b: addDays(k, 6) });
  return out;
}
const inB = (k, b) => k && k >= b.a && k <= b.b;

function lineChart(B, series, unit, fixedMax) { // series: [{name, c, values, dash}]
  const W = 720, H = 240, l = 46, r = 34, t = 14, bt = 30, iw = W - l - r, ih = H - t - bt;
  const all = series.flatMap(x => x.values).filter(v => v != null);
  if (!all.length) return '<p class="empty">Not enough marked pieces in this range yet.</p>';
  const raw = fixedMax || Math.max(...all) * 1.15 || 1, stepv = fixedMax ? 25 : [1, 2, 5, 10, 20, 50, 100].find(s => raw / s <= 5) || 100, max = fixedMax || Math.ceil(raw / stepv) * stepv;
  const x = n => l + (B.length < 2 ? iw / 2 : (n * iw) / (B.length - 1)), y = v => t + ih - (v / max) * ih;
  let g = "";
  for (let v = 0; v <= max + 1e-9; v += stepv) g += `<line x1="${l}" x2="${W - r}" y1="${y(v)}" y2="${y(v)}" class="gl"/><text x="${l - 8}" y="${y(v) + 4}" class="yl">${v}${unit === "%" ? "%" : ""}</text>`;
  const every = Math.ceil(B.length / 8);
  B.forEach((b, n) => { if (n % every === 0 || n === B.length - 1) g += `<text x="${x(n)}" y="${H - 8}" class="xl2">${esc(b.label)}</text>`; });
  const mean = a => { const v = a.filter(x => x != null); return v.length ? v.reduce((p, q) => p + q, 0) / v.length : null; };
  series.filter(s => s.avg).forEach(s => { const m = mean(s.values); if (m == null) return; s.mean = m;
    g += `<line x1="${l}" x2="${W - r}" y1="${y(m)}" y2="${y(m)}" stroke="${s.c}" stroke-width="1.5" stroke-dasharray="2 4" opacity=".85"/><line x1="${l}" x2="${W - r}" y1="${y(m)}" y2="${y(m)}" stroke="transparent" stroke-width="12" data-tip="${esc(s.name + ", average for the period: " + (unit === "%" ? Math.round(m) + "%" : hrs(m)))}"/>`; });
  series.forEach(s => {
    let d = "", pen = false;
    s.values.forEach((v, n) => { if (v == null) { pen = false; return; } d += (pen ? "L" : "M") + x(n).toFixed(1) + " " + y(v).toFixed(1); pen = true; });
    g += `<path d="${d}" fill="none" stroke="${s.c}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"${s.dash ? ' stroke-dasharray="6 5"' : ""}/>`;
    s.values.forEach((v, n) => { if (v == null) return; const tip = `${s.name}, ${S.trendGrain === "week" ? "week of " : ""}${B[n].label}: ${unit === "%" ? v + "%" : hrs(v)}`;
      g += `<circle cx="${x(n)}" cy="${y(v)}" r="${s.dash ? 3 : 4}" fill="${s.c}" stroke="var(--panel)" stroke-width="2"/><circle cx="${x(n)}" cy="${y(v)}" r="12" fill="transparent" data-tip="${esc(tip)}"/>`; });
  });
  return `<svg class="lc" viewBox="0 0 ${W} ${H}" role="img" aria-label="Trend chart">${g}</svg><div class="legend">${series.map(s => `<span class="${s.dash ? "dash" : ""}" style="--c:${s.c}">${esc(s.name)}</span>`).join("")}${series.filter(s => s.mean != null).map(s => `<span class="dot" style="--c:${s.c}">${esc(s.name)} average: <b>${unit === "%" ? Math.round(s.mean) + "%" : hrs(s.mean)}</b></span>`).join("")}</div>`;
}

function personOptions(cur) {
  const w = new Set(), gd = new Set(), ve = new Set();
  DB.items.forEach(i => { if (i.cw) w.add(i.cw); i.gd.forEach(n => (roleOf(i) === "ve" ? ve : gd).add(n)); });
  const grp = (label, pre, set) => set.size ? `<optgroup label="${label}">${[...set].sort().map(n => `<option value="${pre}:${esc(n)}"${cur === pre + ":" + n ? " selected" : ""}>${esc(n)}</option>`).join("")}</optgroup>` : "";
  return `<option value="">Whole team</option>${grp("Writers", "w", w)}${grp("Graphic designers", "gd", gd)}${grp("Video editors", "ve", ve)}`;
}
const splitPerson = v => { const k = v.indexOf(":"); return k < 0 ? [null, null] : [v.slice(0, k), v.slice(k + 1)]; };
const trendCtl = (id, cur) => `<div class="ctl">${rangeSeg("trendGrain", S.trendGrain, [["week", "By week"], ["day", "By day"]])}<label>Person<select id="${id}">${personOptions(cur)}</select></label></div>`;

function effTrend() {
  const B = trendBuckets(), clean = DB.items.filter(i => i.stage === "Posted" && !i.notLive);
  const med = (f, k) => B.map(b => median(clean.filter(i => inB(dayKey(i.po), b) && f(i) && i[k] > 0).map(i => i[k])));
  const [r, n] = splitPerson(S.effPerson);
  let series, note;
  if (!r) {
    series = [{ name: "Scripting", c: "var(--p1)", values: med(() => true, "wh"), avg: true }, { name: "Production", c: "var(--p3)", values: med(() => true, "ph"), avg: true }, { name: "Awaiting publishing", c: "var(--p2)", values: med(() => true, "wa"), avg: true }, { name: "Plan to publish", c: "var(--p4)", values: med(() => true, "pp"), avg: true }];
    note = "Median working hours of pieces published in each period; dotted lines are the average for the whole range. Lower is faster.";
  } else {
    const k = r === "w" ? "wh" : "ph", stage = r === "w" ? "scripting" : "production";
    const mine = r === "w" ? i => i.cw === n : i => roleOf(i) === r && i.gd.includes(n), peers = r === "w" ? () => true : i => roleOf(i) === r;
    series = [{ name: n, c: "#fa814e", values: med(mine, k), avg: true }, { name: r === "w" ? "All writers" : r === "gd" ? "All graphic designers" : "All video editors", c: "var(--ink2)", values: med(peers, k), dash: true, avg: true }];
    note = `${esc(n)} (${ROLE[r].toLowerCase()}), median ${stage} hours, against their own group. Dotted lines are each one's average for the period.`;
  }
  return `<section class="card"><div class="head" style="margin-bottom:6px"><div><h2>Trend, ${S.trendGrain === "week" ? "week by week" : "day by day"}</h2><p class="sub">${note}</p></div>${trendCtl("effPerson", S.effPerson)}</div>${lineChart(B, series, "h")}</section>`;
}

function compTrend() {
  const B = trendBuckets();
  const posted = b => DB.items.filter(i => i.stage === "Posted" && inB(dayKey(i.po), b)), created = b => DB.items.filter(i => i.stage !== "Dropped" && inB(dayKey(i.created), b));
  const team = (f = () => true) => B.map(b => avg(scoreSet(posted(b).filter(f), created(b).filter(f)).map(x => x.v)));
  const writerScore = (b, f) => { const a = created(b).filter(f), past = a.filter(i => i.stage !== "Planned"); return avg([pct(past.filter(i => i.ws || i.wd).length, past.length), pct(a.filter(i => i.script === "T").length, a.filter(i => i.script).length)]); };
  const makerScore = (b, f) => { const a = created(b).filter(f), done = a.filter(i => ["Production Done", "Posted"].includes(i.stage)), pub = a.filter(i => i.stage === "Posted"); return avg([pct(done.filter(i => i.ps).length, done.length), pct(pub.filter(i => i.pd).length, pub.length)]); };
  const [r, n] = splitPerson(S.compPerson);
  let series, note;
  if (!r) {
    series = [{ name: "Whole team", c: "#fa814e", values: team(), avg: true }, ...PROPS.map(p => ({ name: p, c: pcol(p), values: team(i => i.prop === p), dash: true }))];
    note = "Board discipline score in each period (average of the six habits above); the dotted line is the team average for the range. 90% and above is good.";
  } else {
    const score = r === "w" ? writerScore : makerScore, mine = r === "w" ? i => i.cw === n : i => roleOf(i) === r && i.gd.includes(n), peers = r === "w" ? i => !!i.cw : i => roleOf(i) === r;
    series = [{ name: n, c: "#fa814e", values: B.map(b => score(b, mine)), avg: true }, { name: r === "w" ? "All writers" : r === "gd" ? "All graphic designers" : "All video editors", c: "var(--ink2)", values: B.map(b => score(b, peers)), dash: true, avg: true }];
    note = r === "w" ? `${esc(n)}: share of pieces with Scripting marked and the script in team storage.` : `${esc(n)}: share of pieces with In Production and Production Completed marked.`;
  }
  return `<section class="card"><div class="head" style="margin-bottom:6px"><div><h2>Trend, ${S.trendGrain === "week" ? "week by week" : "day by day"}</h2><p class="sub">${note}</p></div>${trendCtl("compPerson", S.compPerson)}</div>${lineChart(B, series, "%", 100)}</section>`;
}

// post images, loaded after each render
function fitEmbeds() {
  document.querySelectorAll(".thumb.ig iframe").forEach(f => { const w = f.parentElement.clientWidth; if (w) { const k = w / 400; f.style.transform = `scale(${k})`; f.style.top = -60 * k + "px"; } });
}
addEventListener("resize", () => { clearTimeout(fitEmbeds._t); fitEmbeds._t = setTimeout(fitEmbeds, 150); });
async function hydrate() {
  fitEmbeds();
  const cards = [...document.querySelectorAll(".post[data-id]")];
  if (!cards.length || !window.PravaahData.thumbs) return;
  const byId = new Map(DB.items.map(i => [i.id, i]));
  const cache = await window.PravaahData.thumbs(cards.map(c => byId.get(+c.dataset.id)).filter(Boolean));
  cards.forEach(c => { const u = cache.get(+c.dataset.id); const t = c.querySelector(".thumb"); if (u && t && !t.querySelector("img") && !t.querySelector("iframe")) { const im = new Image(); im.alt = ""; im.loading = "lazy"; im.src = u; t.prepend(im); t.classList.add("has-img"); } });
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
  const t = e.target, map = { effPerson: "effPerson", compPerson: "compPerson", dayPick: "day", wallDay: "wallDay", wallProp: "wallProp", wallPlat: "wallPlat", wallFmt: "wallFmt", repKey: "repKey", repDay: "repDay" };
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
