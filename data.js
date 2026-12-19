// Data layer: returns { updated: Date, now: Date, source: string, user: string, items: [...] }
// Every item is normalised so the views never touch SharePoint field names.
window.PravaahData = (() => {
  const cfg = window.PRAVAAH;
  const GRAPH = "https://graph.microsoft.com/v1.0";
  const SCOPES = ["Sites.Read.All", "User.Read"];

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

  // ---------- live (Microsoft sign-in + Graph) ----------
  let app = null, account = null, siteId = null, listId = null;
  async function signIn() {
    if (!window.msal) throw new Error("Microsoft sign-in library did not load");
    if (!app) {
      app = new msal.PublicClientApplication({
        auth: { clientId: cfg.live.clientId, authority: "https://login.microsoftonline.com/" + cfg.live.tenantId, redirectUri: location.origin + "/" },
        cache: { cacheLocation: "localStorage" }
      });
      await app.initialize();
      const r = await app.handleRedirectPromise();
      account = (r && r.account) || app.getAllAccounts()[0] || null;
    }
    if (!account) { await app.loginRedirect({ scopes: SCOPES, prompt: "select_account" }); return new Promise(() => {}); }
    try {
      return (await app.acquireTokenSilent({ scopes: SCOPES, account })).accessToken;
    } catch (e) {
      await app.acquireTokenRedirect({ scopes: SCOPES, account }); return new Promise(() => {});
    }
  }
  async function g(token, url, opts = {}) {
    const res = await fetch(url.startsWith("http") ? url : GRAPH + url, { ...opts, headers: { Authorization: "Bearer " + token, ...(opts.headers || {}) } });
    if (!res.ok) throw new Error(`Microsoft 365 answered ${res.status} for ${url.split("?")[0].slice(-60)}`);
    return res.json();
  }
  async function all(token, url) { const out = []; while (url) { const d = await g(token, url); out.push(...d.value); url = d["@odata.nextLink"]; } return out; }

  const FIELDS = "Title,ContentID,Property,ContentFormat,Category,TargetDate,Stage,PlanSource,WritingStarted,WritingDone,ProductionStarted,ProductionDone,PostedOn,WritingHrs,QueueHrs,ProductionHrs,WaitingHrs,PlanToPostHrs,NotLive,PostLink,Platforms,Created,ScriptLink,WorkFolder,CWLookupId,GDVE,GDVELookupId,Narrative";
  async function live() {
    const token = await signIn();
    if (!siteId) siteId = (await g(token, `/sites/${cfg.live.host}:${cfg.live.sitePath}`)).id;
    listId = listId || cfg.live.listId;
    const [items, users] = await Promise.all([
      all(token, `/sites/${siteId}/lists/${listId}/items?expand=fields($select=${FIELDS})&$top=999`),
      all(token, `/sites/${siteId}/lists/User%20Information%20List/items?expand=fields($select=Title)&$top=999`).catch(() => [])
    ]);
    const names = Object.fromEntries(users.map(u => [String(u.id), u.fields.Title]));
    const person = v => (v && typeof v === "object" ? v.LookupValue || names[String(v.LookupId)] : names[String(v)]) || "";
    const rows = items.map(it => {
      const f = it.fields || {}, sl = f.ScriptLink && f.ScriptLink.Url, gdv = Array.isArray(f.GDVE) ? f.GDVE : Array.isArray(f.GDVELookupId) ? f.GDVELookupId : [];
      return { ...f, ID: +it.id, Created: f.Created || it.createdDateTime, Platforms: [].concat(f.Platforms || []).join("+"),
        ScriptKind: sl ? (/-my\.sharepoint/i.test(sl) ? "P" : "T") : "", WorkFolder: f.WorkFolder && f.WorkFolder.Url || "",
        CW: person(f.CWLookupId), GDVE: gdv.map(person).filter(Boolean).join("+") };
    });
    const now = new Date();
    return { updated: now, now, source: "Live from the Content Board", user: account.name || account.username, items: rows.map(normalise) };
  }

  // ---------- post images from each piece's 04 Final folder ----------
  const thumbCache = new Map();
  async function thumbs(list) {
    if (cfg.mode !== "live" || !app) return thumbCache;
    const todo = list.filter(i => i.folder && !thumbCache.has(i.id));
    if (!todo.length) return thumbCache;
    const token = await signIn();
    for (let n = 0; n < todo.length; n += 20) {
      const chunk = todo.slice(n, n + 20);
      const requests = chunk.map(i => {
        const rel = decodeURIComponent(new URL(i.folder).pathname).replace(/^\/sites\/[^/]+\/Shared Documents\//, "");
        const path = (rel + "/04 Final").split("/").map(encodeURIComponent).join("/");
        return { id: String(i.id), method: "GET", url: `/sites/${siteId}/drive/root:/${path}:/children?$select=name,file&$expand=thumbnails($select=large)&$top=10` };
      });
      try {
        const res = await g(token, "/$batch", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ requests }) });
        res.responses.forEach(r => {
          const files = (r.body && r.body.value) || [];
          const f = files.find(x => x.thumbnails && x.thumbnails.length && x.thumbnails[0].large);
          thumbCache.set(+r.id, f ? f.thumbnails[0].large.url : "");
        });
      } catch (e) { chunk.forEach(i => thumbCache.set(i.id, "")); }
    }
    return thumbCache;
  }

  function signOut() { if (app && account) app.logoutRedirect({ account }); }

  return { load: () => (cfg.mode === "live" ? live() : snapshot()), thumbs, signOut };
})();
