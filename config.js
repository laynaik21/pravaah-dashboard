// One canonical address: Microsoft sign-in is registered for this host only.
if (location.hostname === "pravaah-dashboard.vercel.app") location.replace("https://pravaah-dashboard-pravaah4.vercel.app/" + location.hash);
// Where the dashboard gets its data.
// "live": signs the viewer in with their Pravaah Microsoft account and reads the Content Board directly.
// "snapshot": reads data/board.json (used only for offline previews).
window.PRAVAAH = {
  mode: "live",
  snapshotUrl: "data/board.json",
  live: {
    tenantId: "eba1f0bf-8d18-413e-85ec-d546add5db79",
    clientId: "46b9572f-dd27-4187-863f-01845b123326", // "Pravaah Dashboard" app registration
    host: "pravaahstudio.sharepoint.com",
    sitePath: "/sites/Comms",
    listId: "63d26c35-e2f6-4a51-a9a9-04aac0125067", // Content Board
    site: "https://pravaahstudio.sharepoint.com/sites/Comms"
  },
  autoRefreshHourIST: 19   // the page pulls fresh data at 7 pm while open
};
