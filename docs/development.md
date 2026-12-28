# Development

How to build, run and test Hugin from source. What it does and how to install it is in the [README](../README.md). Commands, flags and config fields are in the [reference](reference.md).

## Requirements

- [.NET 10 SDK](https://dotnet.microsoft.com/download/dotnet/10.0), 10.0.405 or a newer 10.0 release (`global.json`)
- Node 22.22.2+, 24.15+ or 26+
- PowerShell for the build scripts

## Build from source

```powershell
git clone https://github.com/malinfossum/hugin.git
cd hugin
npm ci --prefix hugin-web
.\build.ps1
```

Run `npm ci` before the first build and again when the frontend dependencies change. `build.ps1` does not install them.

The script builds the frontend into `Hugin.Api/wwwroot`, publishes both exes into `publish\`, and a self-contained single-file `Hugin.exe` (frontend embedded) into `publish-single\`. Run `publish\hugin-api.exe` or `publish-single\Hugin.exe` for the dashboard.

Config and database live beside the exe that runs. To start with your own settings, copy the example there:

```powershell
Copy-Item hugin.json.example publish\hugin.json
```

A rebuild keeps `publish\hugin.json` and `publish\hugin.db`. `dotnet run` uses its own pair under `bin\`, so it never shares a database with the published exes.

## Run while developing

Two terminals, from the repo root:

```powershell
dotnet run --project Hugin.Api -- --no-browser
```

```powershell
npm run dev --prefix hugin-web
```

Open `http://localhost:5173`. Vite proxies `/api` to the API on port 5111. Frontend conventions are in [`hugin-web/README.md`](../hugin-web/README.md).

## Tests

```powershell
npm run build --prefix hugin-web   # once, before the first dotnet test
dotnet test
npm test --prefix hugin-web
npm run lint --prefix hugin-web
```

The API tests start the real host, which serves `Hugin.Api/wwwroot`. On a clean checkout that folder does not exist, and they fail until the frontend has been built once.

[Ward](https://github.com/malinfossum/ward) runs the checks on every pull request.

## Folder layout

- `Hugin.Core/`: pure domain, no I/O. Models, filters, sync logic and the command parser
- `Hugin.Infrastructure/`: database, HTTP clients and config
- `Hugin.Console/` and `Hugin.Api/`: thin hosts over the same core, one for the command line and one for the dashboard
- `Hugin.Tests/`: NUnit tests for all of the C# code
- `hugin-web/`: the React frontend, with its Vitest tests beside the code
- `demo/`: config and fictional pipeline for the hosted demo
- `docs/`: the [reference](reference.md), the [project note](project-note.md), brand assets, and one spec per version under `specs/`

## Demo

`publish-demo.ps1` builds the hosted demo, a self-contained Linux build on Azure App Service, and zips it. It needs `npm ci` first, like `build.ps1`. Deployment notes are in [the demo spec](specs/2026-09-03-hugin-demo-deployment.md).

## Screenshots

The README screenshots in `docs/assets/` show a local run with made-up companies and ads. Retake them the same way, against a separate folder (`--config <path>`), never against a real `hugin.db`.
