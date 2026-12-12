<p align="center">
  <a href="http://nestjs.com/" target="blank"><img src="https://nestjs.com/img/logo-small.svg" width="120" alt="Nest Logo" /></a>
</p>

[circleci-image]: https://img.shields.io/circleci/build/github/nestjs/nest/master?token=abc123def456
[circleci-url]: https://circleci.com/gh/nestjs/nest

  <p align="center">A progressive <a href="http://nodejs.org" target="_blank">Node.js</a> framework for building efficient and scalable server-side applications.</p>
    <p align="center">
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/v/@nestjs/core.svg" alt="NPM Version" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/l/@nestjs/core.svg" alt="Package License" /></a>
<a href="https://www.npmjs.com/~nestjscore" target="_blank"><img src="https://img.shields.io/npm/dm/@nestjs/common.svg" alt="NPM Downloads" /></a>
<a href="https://circleci.com/gh/nestjs/nest" target="_blank"><img src="https://img.shields.io/circleci/build/github/nestjs/nest/master" alt="CircleCI" /></a>
<a href="https://discord.gg/G7Qnnhy" target="_blank"><img src="https://img.shields.io/badge/discord-online-brightgreen.svg" alt="Discord"/></a>
<a href="https://opencollective.com/nest#backer" target="_blank"><img src="https://opencollective.com/nest/backers/badge.svg" alt="Backers on Open Collective" /></a>
<a href="https://opencollective.com/nest#sponsor" target="_blank"><img src="https://opencollective.com/nest/sponsors/badge.svg" alt="Sponsors on Open Collective" /></a>
  <a href="https://paypal.me/kamilmysliwiec" target="_blank"><img src="https://img.shields.io/badge/Donate-PayPal-ff3f59.svg" alt="Donate us"/></a>
    <a href="https://opencollective.com/nest#sponsor"  target="_blank"><img src="https://img.shields.io/badge/Support%20us-Open%20Collective-41B883.svg" alt="Support us"></a>
  <a href="https://twitter.com/nestframework" target="_blank"><img src="https://img.shields.io/twitter/follow/nestframework.svg?style=social&label=Follow" alt="Follow us on Twitter"></a>
</p>
  <!--[![Backers on Open Collective](https://opencollective.com/nest/backers/badge.svg)](https://opencollective.com/nest#backer)
  [![Sponsors on Open Collective](https://opencollective.com/nest/sponsors/badge.svg)](https://opencollective.com/nest#sponsor)-->

## Description

[Nest](https://github.com/nestjs/nest) framework TypeScript starter repository.

## Project setup

```bash
$ npm install
```

## Gemini diagram generation

Create `app/.env.local` from `app/.env.local.example` and set `GEMINI_API_KEY` to a
Google AI Studio API key. This local file is ignored by Git; do not put API keys
in the tracked `.env` file. `GEMINI_MODEL` is optional and defaults to
`gemini-2.5-flash`. Restart the API after changing these values.

The generator supports Inline class and activity diagrams. Requests for other
formats or unrelated tasks receive a concise out-of-scope response and leave the
current diagram source unchanged.

## MCP server for AI agents

The API is also an MCP server (Streamable HTTP at `/api/mcp`, for example
`http://localhost:3001/api/mcp`). It exposes:

| Tool | Purpose |
| --- | --- |
| `inline_list_diagram_types` | Supported diagram types and required `meta.inline` version |
| `inline_syntax_reference` | Inline YAML syntax for class, activity, or use case diagrams |
| `inline_example` | A small valid starting document |
| `inline_validate` | Parse and validate a document, returning diagnostics |
| `inline_render` | Render to SVG, scene JSON, or both |

It also serves the `inline://syntax` resource and an `author-inline-diagram`
prompt. Any MCP client (Claude, Codex, Cursor, an agent framework) can connect:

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

For agents without MCP, `skills/inline-diagrams/SKILL.md` teaches the same
workflow: choose a type, write Inline YAML, validate, render.

## Authentication and saved conversations

The email magic-link service is a separate NestJS application in `auth-server/`.
It verifies email addresses, stores auth users/credentials/audit events in
`auth_db`, and creates revocable sessions in the Inline API database
(`inline_db`). The API persists conversation sessions, messages, activity/IP
audits, token usage, and immutable script versions.

The API creates and updates its PostgreSQL tables when it starts.

The Angular client provides email sign-in, conversation switching, saved
script-version loading, conversation deletion, and lifetime account usage.
Guests can generate up to three diagrams per IP address; signed-in users are
not subject to this guest limit. Out-of-scope prompts and failed generations
do not consume it. The API also exposes:

- `GET/POST /api/sessions`, `GET /api/sessions/usage`,
  `GET /api/sessions/profile`, `PATCH /api/sessions/profile`,
  `GET /api/sessions/history?q=term&page=1&pageSize=10`,
  `DELETE /api/sessions`, `GET/PATCH/DELETE /api/sessions/:id`, and
  `POST /api/sessions/:id/activate`
- `GET/POST /api/sessions/:id/messages`
- `GET/POST /api/sessions/:id/scripts` and
  `GET /api/sessions/:id/scripts/:version`
- `GET /api/sessions/:id/activity`
- `GET /api/sessions/:id/token-consumption`
- `POST /auth/request-link`, `POST /auth/verify`, `GET /auth/me`, and
  `POST /auth/logout`

For a complete local stack, copy the root `.env.example` to `.env`, set the
Gemini key and SMTP settings, then run:

```bash
docker compose up --build
```

Open `http://localhost:4001`. The Compose database creates separate `inline_db`
and `auth_db` databases. The default database password and insecure-cookie
setting are for local development only. In production, set a strong
`POSTGRES_PASSWORD`, configure SMTP, serve the web app over HTTPS and set
`COOKIE_SECURE=true`. Set `TRUST_PROXY_HOPS` only to the number of trusted
reverse proxies in front of the API.

`npm start --prefix web` runs Angular on port 4001 and uses its dev proxy to the
API (3001) and auth service (3002). Start the API and auth service separately
with their respective npm scripts when not using Compose.

## Compile and run the project

```bash
# development
$ npm run start

# watch mode
$ npm run start:dev

# production mode
$ npm run start:prod
```

## Run tests

```bash
# unit tests
$ npm run test

# e2e tests
$ npm run test:e2e

# test coverage
$ npm run test:cov
```

## Deployment

When you're ready to deploy your NestJS application to production, there are some key steps you can take to ensure it runs as efficiently as possible. Check out the [deployment documentation](https://docs.nestjs.com/deployment) for more information.

If you are looking for a cloud-based platform to deploy your NestJS application, check out [Mau](https://mau.nestjs.com), our official platform for deploying NestJS applications on AWS. Mau makes deployment straightforward and fast, requiring just a few simple steps:

```bash
$ npm install -g @nestjs/mau
$ mau deploy
```

With Mau, you can deploy your application in just a few clicks, allowing you to focus on building features rather than managing infrastructure.

## Observability

In production applications, observability is essential for understanding how your system behaves, detecting issues early, and maintaining reliable performance.

[NestJS Observe](https://observe.nestjs.com) automatically instruments your NestJS application, giving you deep visibility into your system with minimal setup:

- **Distributed tracing:** Follow requests across services and understand how they flow through your system.
- **Waterfall analysis:** Visualize request execution and identify slow operations, bottlenecks, and unexpected delays.
- **Performance analysis:** Analyze application performance in real time and quickly pinpoint areas that need optimization.
- **Metrics:** Track key application and infrastructure metrics to understand system health and performance trends.
- **Logging:** Centralize and correlate logs with traces and other telemetry to make debugging easier.
- **Error tracking:** Detect errors quickly and investigate their root causes with the surrounding context.
- **SLA monitoring:** Track service-level objectives and identify when your application is approaching or exceeding defined thresholds.
- **Alarms and alerts:** Set up alerts for critical errors, performance degradation, SLA violations, and other anomalies so your team can react quickly.

This project is already instrumented. To connect it, run this and approve the code it prints at [observe.nestjs.com/link](https://observe.nestjs.com/link) - signing up for free if you have no account:

```bash
$ npx @nestjs/observe link
```

It writes the app key and secret into `.env` and makes every `nest start` script (`start`, `start:dev`, `start:debug`) load it. In production, set `OBSERVE_APP_KEY` and `OBSERVE_APP_SECRET` in the environment instead.

Or do it by hand: create an application and an API key at [observe.nestjs.com](https://observe.nestjs.com), and set the pair as `OBSERVE_APP_KEY` and `OBSERVE_APP_SECRET` in the environment the app runs in.

The free plan needs no payment details and covers 300,000 events a month. You can also browse the [live demo](https://www.observe-demo.nestjs.com/dashboard) first - the whole dashboard over a busy service's data, with nothing to install.

## Resources

Check out a few resources that may come in handy when working with NestJS:

- Visit the [NestJS Documentation](https://docs.nestjs.com) to learn more about the framework.
- For questions and support, please visit our [Discord channel](https://discord.gg/G7Qnnhy).
- To dive deeper and get more hands-on experience, check out our official video [courses](https://courses.nestjs.com/).
- Deploy your application to AWS with the help of [NestJS Mau](https://mau.nestjs.com) in just a few clicks.
- Auto-instrument your application with [NestJS Observe](https://observe.nestjs.com). Distributed tracing, metrics, and logging made easy. Error tracking and performance monitoring for your NestJS applications.
- Visualize your application graph and interact with the NestJS application in real-time using [NestJS Devtools](https://devtools.nestjs.com).
- Need help with your project (part-time to full-time)? Check out our official [enterprise support](https://enterprise.nestjs.com).
- To stay in the loop and get updates, follow us on [X](https://x.com/nestframework) and [LinkedIn](https://linkedin.com/company/nestjs).
- Looking for a job, or have a job to offer? Check out our official [Jobs board](https://jobs.nestjs.com).

## Support

Nest is an MIT-licensed open source project. It can grow thanks to the sponsors and support by the amazing backers. If you'd like to join them, please [read more here](https://docs.nestjs.com/support).

## Stay in touch

- Author - [Kamil Myśliwiec](https://twitter.com/kammysliwiec)
- Website - [https://nestjs.com](https://nestjs.com/)
- Twitter - [@nestframework](https://twitter.com/nestframework)

## License

Nest is [MIT licensed](https://github.com/nestjs/nest/blob/master/LICENSE).
