// Data layer: returns { updated: Date, now: Date, source: string, user: string, items: [...] }
// Every item is normalised so the views never touch SharePoint field names.
window.PravaahData = (() => {
  const cfg = window.PRAVAAH;

  const platformsOf = link => {
    const out = new Set();
    (link || "").split(/\s+/).filter(Boolean).forEach(u => {
      if (/instagram\.com/i.test(u)) out.add("Instagram");
      else if (/facebook\.com|fb\.watch|fb\.com/i.test(u)) out.add("Facebook");
      else if (/(^|\/\/|\.)(x|twitter)\.com/i.test(u)) out.add("X");
      else if (/youtu\.?be/i.test(u)) out.add("YouTube");
      else if (/^https?:/i.test(u)) out.add("Other");
    });
    return [...out];
  };
  const firstUrl = link => ((link || "").match(/https?:\/\/\S+/) || [""])[0];

  const normalise = r => ({
    id: r.ID, title: (r.Title || "").trim(), cid: r.ContentID || "", prop: r.Property || "Unassigned",
    fmt: r.ContentFormat || "Other", cat: r.Category || "", narrative: (r.Narrative || "").trim(),
    stage: r.Stage || "Planned", plan: r.PlanSource || "",
    target: r.TargetDate, created: r.Created, ws: r.WritingStarted, wd: r.WritingDone,
    ps: r.ProductionStarted, pd: r.ProductionDone, po: r.PostedOn,
    wh: r.WritingHrs, qh: r.QueueHrs, ph: r.ProductionHrs, wa: r.WaitingHrs, pp: r.PlanToPostHrs,
    notLive: !!r.NotLive, link: (r.PostLink || "").trim(), url: firstUrl(r.PostLink),
    platforms: platformsOf(r.PostLink), script: r.ScriptKind || "", folder: r.WorkFolder || "",
    cw: r.CW || "", gd: r.GDVE ? String(r.GDVE).split("+").filter(Boolean) : []
  });

  // ---------- snapshot (preview) ----------
  async function snapshot() {
    const res = await fetch(cfg.snapshotUrl + "?t=" + Date.now(), { cache: "no-store" });
    if (!res.ok) throw new Error("Could not read " + cfg.snapshotUrl);
    const d = await res.json();
    const rows = d.rows.map(a => Object.fromEntries(d.cols.map((c, i) => [c, a[i]])));
    const when = new Date(d.exportedAt);
    return { updated: when, now: when, source: "Snapshot of the Content Board", user: "", items: rows.map(normalise) };
  }

  // ---------- live (shared passcode, data read by the server) ----------
  const KEY = "pravaah-pass";
  const getPass = () => { try { return localStorage.getItem(KEY) || ""; } catch (e) { return ""; } };
  const setPass = v => { try { v ? localStorage.setItem(KEY, v) : localStorage.removeItem(KEY); } catch (e) {} };
  class NeedPass extends Error {}
  async function live() {
    const pass = getPass();
    if (!pass) throw new NeedPass("");
    const res = await fetch("/api/board", { headers: { "x-dashboard-pass": pass }, cache: "no-store" });
    if (res.status === 401) { setPass(""); throw new NeedPass("That passcode did not work. Please check it and try again."); }
    const d = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(d.error || "The server answered " + res.status);
    const now = new Date();
    return { updated: new Date(d.at), now, source: "Live from the Content Board", user: "", items: d.rows.map(normalise) };
  }
  const thumbs = async () => new Map();
  function signOut() { setPass(""); location.reload(); }

  return { load: () => (cfg.mode === "live" ? live() : snapshot()), thumbs, signOut, setPass, NeedPass };
})();
