# Pravaah content operations dashboard

A static web dashboard for leadership. It reads the SharePoint **Content Board** (Comms site) live through Microsoft Graph after the viewer signs in with their Pravaah Microsoft account. No data is stored in this repository or on Vercel.

## Pages
- **Today**: posted vs planned, on-time rate, overdue, finished-but-not-posted, posts without links, per-property cards, 14-day trend, needs-attention list. Any date can be picked.
- **Content wall**: posts as cards (image from the piece's `04 Final` folder) that open the live post; by day, 7 or 30 days; filters for property, platform, format and search.
- **Pipeline**: open work by stage, time in stage, writer and editor queues.
- **Efficiency**: median working hours per stage, by format and by person.
- **Compliance**: six Board habits scored by property and person.
- **Reports**: weekly or monthly, compared with the previous period, printable to PDF.

## How data refreshes
The page reads the Board every time it opens, when **Refresh now** is pressed, and automatically at 7 pm IST while open.

## Configuration
`config.js` holds the Microsoft tenant id, the app (client) id of the **Pravaah Dashboard** app registration, and the Content Board list id. The app registration is a single-page application with delegated Microsoft Graph permissions `Sites.Read.All` and `User.Read`; its redirect URI must match the site address.

## Files
`index.html`, `styles.css`, `config.js`, `data.js` (sign-in and Graph reads), `app.js` (all views). No build step; Vercel serves the folder as it is.

## Deploys

Pushes to `main` deploy automatically to https://pravaah-dashboard-pravaah4.vercel.app via the Vercel GitHub integration.
