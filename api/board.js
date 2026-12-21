// Reads the Content Board with the dashboard's own read-only key and returns it
// to the page, but only when the request carries the shared dashboard passcode.
// Secrets live in Vercel environment variables, never in this repository:
//   DASHBOARD_PASS, AZURE_TENANT_ID, AZURE_CLIENT_ID, AZURE_CLIENT_SECRET
const crypto = require("crypto");

const HOST = "pravaahstudio.sharepoint.com";
const SITE_PATH = "/sites/Comms";
const LIST_ID = "63d26c35-e2f6-4a51-a9a9-04aac0125067"; // Content Board
const GRAPH = "https://graph.microsoft.com/v1.0";
const FIELDS = "Title,ContentID,Property,ContentFormat,Category,TargetDate,Stage,PlanSource,WritingStarted,WritingDone,ProductionStarted,ProductionDone,PostedOn,WritingHrs,QueueHrs,ProductionHrs,WaitingHrs,PlanToPostHrs,NotLive,PostLink,Platforms,Created,ScriptLink,WorkFolder,CWLookupId,GDVE,GDVELookupId,Narrative";

let token = null, tokenExp = 0, siteId = null;

const same = (a, b) => {
  const x = crypto.createHash("sha256").update(String(a)).digest();
  const y = crypto.createHash("sha256").update(String(b)).digest();
  return crypto.timingSafeEqual(x, y);
};

async function getToken() {
  if (token && Date.now() < tokenExp - 60000) return token;
  const body = new URLSearchParams({
    client_id: process.env.AZURE_CLIENT_ID,
    client_secret: process.env.AZURE_CLIENT_SECRET,
    scope: "https://graph.microsoft.com/.default",
    grant_type: "client_credentials"
  });
  const r = await fetch(`https://login.microsoftonline.com/${process.env.AZURE_TENANT_ID}/oauth2/v2.0/token`, { method: "POST", body });
  const d = await r.json();
  if (!r.ok) throw new Error("Microsoft 365 refused the dashboard key (" + (d.error || r.status) + ")");
  token = d.access_token; tokenExp = Date.now() + d.expires_in * 1000;
  return token;
}
async function g(url) {
  const t = await getToken();
  const r = await fetch(url.startsWith("http") ? url : GRAPH + url, { headers: { Authorization: "Bearer " + t } });
  if (!r.ok) throw new Error(`Microsoft 365 answered ${r.status} for ${url.split("?")[0].slice(-50)}`);
  return r.json();
}
async function all(url) { const out = []; while (url) { const d = await g(url); out.push(...d.value); url = d["@odata.nextLink"]; } return out; }

module.exports = async (req, res) => {
  res.setHeader("Cache-Control", "no-store");
  const pass = process.env.DASHBOARD_PASS;
  if (!pass) return res.status(500).json({ error: "The dashboard passcode is not set up yet." });
  if (!same(req.headers["x-dashboard-pass"] || "", pass)) {
    await new Promise(r => setTimeout(r, 800)); // slows down guessing
    return res.status(401).json({ error: "Wrong passcode." });
  }
  try {
    if (!siteId) siteId = (await g(`/sites/${HOST}:${SITE_PATH}`)).id;
    const [items, users] = await Promise.all([
      all(`/sites/${siteId}/lists/${LIST_ID}/items?expand=fields($select=${FIELDS})&$top=999`),
      all(`/sites/${siteId}/lists/User%20Information%20List/items?expand=fields($select=Title)&$top=999`).catch(() => [])
    ]);
    const names = Object.fromEntries(users.map(u => [String(u.id), u.fields.Title]));
    const person = v => (v && typeof v === "object" ? v.LookupValue || names[String(v.LookupId)] : names[String(v)]) || "";
    const rows = items.map(it => {
      const f = it.fields || {}, sl = f.ScriptLink && f.ScriptLink.Url;
      const gdv = Array.isArray(f.GDVE) ? f.GDVE : Array.isArray(f.GDVELookupId) ? f.GDVELookupId : [];
      return {
        ID: +it.id, Title: f.Title, ContentID: f.ContentID, Property: f.Property, ContentFormat: f.ContentFormat, Category: f.Category,
        TargetDate: f.TargetDate, Stage: f.Stage, PlanSource: f.PlanSource, WritingStarted: f.WritingStarted, WritingDone: f.WritingDone,
        ProductionStarted: f.ProductionStarted, ProductionDone: f.ProductionDone, PostedOn: f.PostedOn,
        WritingHrs: f.WritingHrs, QueueHrs: f.QueueHrs, ProductionHrs: f.ProductionHrs, WaitingHrs: f.WaitingHrs, PlanToPostHrs: f.PlanToPostHrs,
        NotLive: f.NotLive, PostLink: f.PostLink, Narrative: f.Narrative, Created: f.Created || it.createdDateTime,
        ScriptKind: sl ? (/-my\.sharepoint/i.test(sl) ? "P" : "T") : "", WorkFolder: (f.WorkFolder && f.WorkFolder.Url) || "",
        CW: person(f.CWLookupId), GDVE: gdv.map(person).filter(Boolean).join("+")
      };
    });
    res.status(200).json({ at: new Date().toISOString(), rows });
  } catch (e) {
    res.status(502).json({ error: e.message });
  }
};
