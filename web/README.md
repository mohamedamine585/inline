# Inline web

The Angular frontend for Inline's diagram studio. It supports generating class
and activity diagrams through the API, editing Inline YAML, rendering previews,
viewing diagnostics, and downloading YAML or SVG output. Rendered scene graphs
appear as HTML board components placed at ELK's node coordinates, with routed
connectors taken directly from the scene graph. The layout is static; labels can
be edited in place without changing the YAML source, and SVG export preserves
those visual label edits.

## Run locally

Start the API from `app/` on port 3001, then run the frontend:

```powershell
cd web
npm install
npm start
```

Open [http://localhost:4001](http://localhost:4001). The frontend sends requests
to `http://localhost:3001`; the API's CORS origin is configured as
`http://localhost:4001` and `http://127.0.0.1:4001`.

The API generation endpoint requires `ANTHROPIC_API_KEY` and `ANTHROPIC_MODEL`.
Rendering existing YAML only requires the API to be running.

## Production build

```powershell
npm run build
```

Build output is written to `dist/inline-web`.
