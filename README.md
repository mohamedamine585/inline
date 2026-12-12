# Inline

Declarative **diagrams-as-code** for UML. Inline turns small YAML documents
(`.inline.yml`) into clean, deterministic SVG. UML class and activity diagrams
are the primary formats; use case diagrams are also supported.

The engine is published to npm as
[`inline-diagrams`](https://www.npmjs.com/package/inline-diagrams); this
repository also contains the hosted Inline app (NestJS API, Angular web client,
auth service) and the MCP server that exposes the engine to AI agents.

## Two pain points it solves

1. **UML-compliant diagramming.** Write UML class and activity diagrams as
   readable YAML and get standards-shaped SVG — no drawing tool, headless
   browser, or external diagram service. Class diagrams support classes,
   interfaces, members, inheritance, realization, association, aggregation,
   composition, and dependency; activity diagrams support actions, guarded
   decisions, start/end, fork, and join.
2. **Model isolated from style.** The `model` section holds only semantics:
   classes, members, relations, actions, and decisions. Colours, fonts, spacing,
   and per-node overrides live in a separate optional `style` section applied
   after layout, so the model stays reviewable and one document can be re-themed
   without changing it.

```bash
npm install inline-diagrams
```

```ts
import { render } from "inline-diagrams";

const { svg, scene, diagnostics } = await render(`
meta:
  inline: 1
  type: class
  title: Order System

model:
  Customer:
    members:
      - id: UUID
      - name: String
      - placeOrder(): Order
  Order:
    members:
      - id: UUID
      - total: Money
  relations:
    - Customer 1 -> * Order : places
`);
```

## Repository layout

| Path | What it is |
| --- | --- |
| [`engine/`](engine) | TypeScript engine monorepo: parser, diagram modules, ELK layout, SVG renderer, examples, tests |
| [`engine/packages/inline/`](engine/packages/inline) | The published `inline-diagrams` package |
| [`app/`](app) | NestJS API: render, generate, sessions, auth integration, and the MCP server at `/api/mcp` |
| [`web/`](web) | Angular client for authoring, previewing, and saving diagrams |
| [`auth-server/`](auth-server) | NestJS magic-link authentication service |
| [`skills/`](skills) | Agent skill that teaches the Inline YAML workflow without MCP |
| [`deploy/`](deploy) | Deployment assets, including Postgres initialization |
| [`.github/workflows/ci-cd.yml`](.github/workflows/ci-cd.yml) | Verify, npm publish, and container delivery pipeline |

## Engine

The engine implements a compiler-like pipeline:

```
YAML + source maps → domain model → text measurement → ELK layout
→ serializable scene graph → style cascade → SVG
```

- **`@inline/core`** — types, diagnostics, scene graph, measurement interfaces
- **`@inline/parser`** — YAML parsing with line/column source mapping
- **`@inline/layout`** — Eclipse Layout Kernel integration (`elkjs`)
- **`@inline/diagram-class` / `-activity` / `-usecase`** — diagram modules
- **`@inline/renderer-svg`** — pure SVG serialization
- **`@inline/engine`** — pipeline orchestration and module registry
- **`inline-diagrams`** — single-package distribution of the above

See [`engine/README.md`](engine/README.md) for the format reference, styling
system, and extension API.

### Develop the engine

```bash
cd engine
npm install
npm test
npm run typecheck
npm run build --workspace inline-diagrams
npm run render -- examples/payment-pipeline.inline.yml out/payment-pipeline.svg
```

## Run the app

The full stack (API, web client, auth server, Postgres) runs with Docker
Compose:

```bash
cp .env.example .env        # then fill in the values you need
docker compose up --build
```

Services:

| Service | URL |
| --- | --- |
| Web client | http://localhost:4001 |
| API + MCP | http://localhost:3001/api |
| Auth server | http://localhost:3002 |

For local development outside Docker, see [`app/README.md`](app/README.md).
`GEMINI_API_KEY` goes in `app/.env.local` (ignored by Git), never in a tracked
file.

## MCP server

The API exposes the engine to MCP clients over Streamable HTTP:

```json
{
  "mcpServers": {
    "inline": {
      "type": "http",
      "url": "http://localhost:3001/api/mcp"
    }
  }
}
```

Tools: `inline_list_diagram_types`, `inline_syntax_reference`,
`inline_example`, `inline_validate`, and `inline_render`. Agents without MCP
can use [`skills/inline-diagrams/SKILL.md`](skills/inline-diagrams/SKILL.md).

## CI/CD

`.github/workflows/ci-cd.yml` runs on pull requests, pushes to `main`, and `v*`
tags:

1. **`verify`** — installs the engine and apps, typechecks/tests/builds the
   engine, lints/tests/builds the API, builds the auth server and web client,
   and validates all three container images.
2. **`publish-npm`** — on a `v*` tag, checks that the tag matches
   `engine/packages/inline/package.json`, builds `inline-diagrams`, and
   publishes it to npm with provenance. It skips cleanly if that version is
   already on the registry.
3. **`publish-containers`** — on a push, builds the API, auth, and web images
   and pushes them to GHCR as `ghcr.io/<owner>/<repo>-api`, `-auth`, and `-web`.

`publish-npm` needs an `NPM_TOKEN` repository secret: a granular access token
with publish permission and 2FA bypass. After the first release you can switch
the package to npm [Trusted Publishing](https://docs.npmjs.com/trusted-publishers)
(OIDC) and drop the long-lived token.

npm may hold a new version in **Staged Packages** for maintainer approval. If
`npm view inline-diagrams version` does not show the new version after the run,
approve it with 2FA at
[npmjs.com/settings/~/staged-packages](https://www.npmjs.com/settings/~/staged-packages).

### Release a new version

```bash
# bump engine/packages/inline/package.json, then
git commit -am "Release inline-diagrams vX.Y.Z"
git tag vX.Y.Z
git push origin main --tags
```

## License

MIT © Mohamed Amine Tlili. See [`LICENSE`](LICENSE).
