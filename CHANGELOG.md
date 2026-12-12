# Changelog

All notable changes to `inline-diagrams` are documented here. This project
follows [Semantic Versioning](https://semver.org/).

## 1.0.1 — 2026-12-12

- Sharpened the npm description around the two core benefits: UML-compliant
  class and activity diagramming, and a diagram model isolated from visual
  style.
- Added the project README to the repository default branch and aligned the
  package README with the same framing.

## 1.0.0 — 2026-12-12

First stable release.

- UML class, activity, and use case diagrams from `.inline.yml` YAML.
- Deterministic ELK layout and pure SVG serialization.
- Serializable scene graph output alongside the SVG.
- Source-mapped parse and validation diagnostics.
- Public extension API: `DiagramModule`, `registerModule()`, `listModuleTypes()`.
- ESM and CommonJS builds with bundled TypeScript declarations.
- npm provenance through the GitHub Actions release pipeline.

## 0.1.0 — 2026-12-12

- Initial publication of the engine as `inline-diagrams`.
