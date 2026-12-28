# Hugin

![Hugin: job radar for the Norwegian developer market](docs/brand/banner.png)

Hugin is a job radar for the Norwegian developer job market: it **watches public registries** for new companies and job ads in your region and **tracks your outreach pipeline**, from the command line or a local web dashboard.

Named after Odin's raven of thought, who flies out each morning and returns with tidings. His sibling Munin remembers.

**[Try the demo](https://hugin-demo.azurewebsites.net):** read-only, with real job ads and companies for Innlandet and an example pipeline of fictional firms. No personal data, no tracking. It runs on a free tier, so the first visit after idle takes a few seconds.

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/assets/screenshot-light.png">
  <img alt="Hugin's dashboard: what is new since the last visit, two ads that need action and a timeline of deadlines. All companies and ads shown are fictional." src="docs/assets/screenshot-dark.png">
</picture>

---

## Quick start

Download one of these from the [Releases page](https://github.com/malinfossum/hugin/releases):

- **`Hugin.exe`**: the dashboard in a single file, no .NET install needed. Put it anywhere and double-click. It opens at `http://localhost:5111` and asks which part of Norway to cover on the first run.
- **Zip**: the command line (`hugin.exe`) and the dashboard (`hugin-api.exe`), sharing one config and one database. Requires the [.NET 10 runtime](https://dotnet.microsoft.com/download/dotnet/10.0), and the ASP.NET Core 10 runtime from the same page for the dashboard.

A `hugin.json` beside the exe is optional and overrides the defaults. Start from [`hugin.json.example`](hugin.json.example).

Your pipeline holds your own outreach history. It stays in `hugin.db` beside the exe, and both `hugin.json` and `hugin.db` are gitignored.

---

## Usage

**In the dashboard:** review what is new since your last visit, track outreach through `Watching` → `Applied` → `Answered`, star the ones you want to apply to, and export a shortlist (`.md`/`.txt`/`.json`). Every view is a real URL. English or bokmål, dark or light theme, from a phone up to a wide screen.

**On the command line:**

| Command | What it does |
|---------|--------------|
| `hugin sync` | Fetches companies and ads |
| `hugin new` | Shows what is new since your last review |
| `hugin list` | Shows your pipeline |

Every command and option, the localhost API and all `hugin.json` fields: [docs/reference.md](docs/reference.md)

---

## Data sources

- **Enhetsregisteret** (Brønnøysundregistrene): open company data, no authentication. Hugin reads both hovedenheter and underenheter, because regional branch offices are registered as underenheter of parents elsewhere.
- **NAV stillingsfeed** (arbeidsplassen.no): job ads under the [API terms](https://arbeidsplassen.nav.no/vilkar-api). The required deep-link is stored, and an expired ad is never presented as active.

Ads posted only on finn.no are not in the NAV feed, and neither finn.no nor proff.no permits scraping. Hugin lists them (plus LinkedIn) as **Sources**: link-out reminders to check by hand.

---

## Stack

C#, .NET 10, ASP.NET Core, EF Core, SQLite · React, TypeScript, Vite, Tailwind CSS, shadcn/ui, TanStack Router and Query · NUnit, Vitest · CI via Ward

---

## Development

Build from source, tests, folder layout and the demo build: [docs/development.md](docs/development.md)

---

## Links

- [Live demo](https://hugin-demo.azurewebsites.net)
- [Project note](docs/project-note.md): a plain-language summary of what Hugin is, how it works, how it is built and where it stands
- [Report an issue](https://github.com/malinfossum/hugin/issues)

## License

MIT, see [LICENSE](LICENSE).
