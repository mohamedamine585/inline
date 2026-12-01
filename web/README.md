# Inline web

The Angular frontend for Inline's diagram studio. It supports generating class
and activity diagrams through the API, editing Inline YAML, rendering previews,
viewing diagnostics, and downloading YAML or SVG output.

## Run locally

Start the API from `app/` on port 3000, then run the frontend:

```powershell
cd web
npm install
npm start
```

Open [http://localhost:4200](http://localhost:4200). The frontend sends requests
to `http://localhost:3000`; the API's default CORS origin is `http://localhost:4200`.

The API generation endpoint requires `ANTHROPIC_API_KEY` and `ANTHROPIC_MODEL`.
Rendering existing YAML only requires the API to be running.

## Production build

```powershell
npm run build
```

Build output is written to `dist/inline-web`.
