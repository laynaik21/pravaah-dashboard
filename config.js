// One canonical address for the dashboard.
if (location.hostname === "pravaah-dashboard.vercel.app") location.replace("https://pravaah-dashboard-pravaah4.vercel.app/" + location.hash);
// Where the dashboard gets its data.
// "live": asks for the shared passcode, then /api/board reads the Content Board with the dashboard's read-only key.
// "snapshot": reads data/board.json (used only for offline previews).
window.PRAVAAH = {
  mode: "live",
  snapshotUrl: "data/board.json",
  live: { site: "https://pravaahstudio.sharepoint.com/sites/Comms" },
  autoRefreshHourIST: 19   // the page pulls fresh data at 7 pm while open
};
