<div align="center">

<img src="nodes/Clockodo/clockodo.svg" alt="Clockodo logo" width="96" height="96">

# Clockodo for n8n

**Automate Clockodo with n8n:** start and stop the clock, book time entries and lump sums, manage customers, projects, services, absences, teams and co-workers, read work times and reports, plus a trigger for Clockodo webhook events.

[![npm version](https://img.shields.io/npm/v/@bazulu1/n8n-nodes-clockodo.svg)](https://www.npmjs.com/package/@bazulu1/n8n-nodes-clockodo)
[![npm downloads](https://img.shields.io/npm/dm/@bazulu1/n8n-nodes-clockodo.svg)](https://www.npmjs.com/package/@bazulu1/n8n-nodes-clockodo)
[![CI](https://github.com/bazn/n8n-nodes-clockodo/actions/workflows/ci.yml/badge.svg)](https://github.com/bazn/n8n-nodes-clockodo/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE.md)
[![n8n community node](https://img.shields.io/badge/n8n-community%20node-EA4B71.svg)](https://docs.n8n.io/integrations/community-nodes/)

</div>

> [!NOTE]
> **This is not an official Clockodo project.** It is an independent community node, not affiliated with, endorsed by or supported by Clockodo GmbH. For problems with this node, please [open an issue](https://github.com/bazn/n8n-nodes-clockodo/issues) here, not with Clockodo support.

---

## Highlights

- **Clock in and out from anywhere:** start the stopwatch (also backdated), stop it, move its start, or read what is running, e.g. from a chat bot, an NFC tag or a calendar.
- **Time entries without JSON:** book worked time, lump sum values and lump sum services field by field; list the entries of a period with filters for co-worker, customer, project, service, billability and text.
- **Master data:** customers, projects (with budget, deadline, completion), subprojects, services and lump sum services, ready to sync with a CRM or an invoicing tool.
- **Staff:** absences (holidays, sick days, home office, …), teams, co-workers, work time intervals and co-worker reports with target hours, overtime and holidays.
- **Real-time trigger:** 47 Clockodo webhook events (entry started/stopped, absence approved, project budget threshold reached, …); the trigger checks the token and loads the current record.
- **Comfortable to use:** customers, projects, subprojects, services, lump sum services, co-workers and teams are searchable lists loaded live from Clockodo. Project lists follow the selected customer.
- **Safe defaults:** an empty co-worker means the user of the credential; times are converted to UTC from the workflow's time zone; rate limits (HTTP 429) are retried.
- **AI-agent ready:** every operation can be used as a tool by n8n AI agents.
- **Escape hatch:** the *API Request* resource calls any Clockodo endpoint with the node's credential.

## Contents

- [Installation](#installation)
- [Credentials](#credentials)
- [Clockodo node](#clockodo-node)
- [Clockodo Trigger](#clockodo-trigger)
- [Good to know](#good-to-know)
- [Development](#development)
- [Releasing](#releasing)
- [Changelog](CHANGELOG.md) · [Contributing](CONTRIBUTING.md) · [License](#license)

## Installation

**Self-hosted n8n (also in Docker)**

1. Open **Settings → Community Nodes → Install**.
2. Enter `@bazulu1/n8n-nodes-clockodo`, confirm the notice and install.
3. Search for **Clockodo** in the node panel.

In Docker the package lives in the persistent `~/.n8n/nodes` volume and survives restarts. Updates are offered on the same settings page.

<details>
<summary>Install without the UI (e.g. for queue-mode workers)</summary>

```bash
docker exec -it <n8n-container> sh -c "mkdir -p ~/.n8n/nodes && cd ~/.n8n/nodes && npm install @bazulu1/n8n-nodes-clockodo"
docker restart <n8n-container>
```

</details>

> n8n Cloud only allows community nodes that n8n has verified. This package is currently meant for self-hosted n8n.

## Credentials

Choose the method under **Authentication** on the node.

| Credential | Fields |
|---|---|
| **Clockodo API** *(quick start)* | **Email** and **API key** of a Clockodo user, optional **technical contact email** |
| **Clockodo OAuth2 API** | **Client ID** (and secret) of an OAuth client registered with Clockodo, scopes |

- The **API key** is under *Personal data* in Clockodo. **Changing the Clockodo password invalidates the key**; update the credential afterwards.
- Clockodo requires every API-key request to name the calling application and a technical contact. The node sends `X-Clockodo-External-Application: n8n;<contact email>`, using the credential's email when no contact email is set.
- The API acts with the access rights of the Clockodo user, so an administrator sees more than a worker.
- **OAuth2** uses the authorization code flow with PKCE, as Clockodo requires. Clockodo has no developer portal: register a client once with Dynamic Client Registration and use the returned `client_id` (and `client_secret`) in the credential. Add the *OAuth Redirect URL* shown in the n8n credential:

  ```bash
  curl -X POST https://my.clockodo.com/oauth/register \
    -H 'Content-Type: application/json' \
    -d '{"client_name": "n8n", "redirect_uris": ["https://<your-n8n>/rest/oauth2-credential/callback"], "grant_types": ["authorization_code", "refresh_token"], "token_endpoint_auth_method": "client_secret_post"}'
  ```

  Store the answer: the secret is shown only once, and Clockodo deletes registered clients after 90 days without any token activity. The default scopes cover every resource of the node; `full_access` grants every endpoint.

## Clockodo node

### Time tracking

| Resource | Operations |
|---|---|
| **Clock** | Start, Stop, Get Running, Change Start Time |
| **Time Entry** | Create, Get, Get Many, Update, Delete |

- **Start** needs a customer and a service; project, subproject, description, billability and co-worker are optional. *Started At* starts the clock in the past. A clock that is already running is stopped by Clockodo.
- **Stop** and **Change Start Time** work on the running entry of the co-worker when no entry ID is given, and fail with *No clock is running* otherwise.
- **Time Entry → Create** books *Time* (start and end), a *Lump Sum Value* (amount) or a *Lump Sum Service* (quantity × price).
- **Time Entry → Get Many** needs a period (*From*, *To*). *Include Names* adds customer, project, service and co-worker names and the revenue; Clockodo allows only 300 such requests per 15 minutes.

### Master data

| Resource | Operations |
|---|---|
| **Customer** | Create, Get, Get Many, Update, Delete |
| **Project** | Create, Get, Get Many, Update, Delete, Complete, Reopen |
| **Subproject** | Create, Get, Get Many, Update, Delete, Complete, Reopen |
| **Service** | Create, Get, Get Many, Update, Delete |
| **Lump Sum Service** | Create, Get, Get Many, Update, Delete |

- **Get Many** filters by *Active* and a full-text *Search*; projects also by customer and completion, subprojects by project and completion.
- **Budget:** choose *Hours* or *Money*, an amount and whether it is a hard budget. *No Budget* removes it.
- **Delete** offers *Dry Run* (check only) and *Force* (delete although time entries refer to the record). Usually it is better to set the record inactive.
- Lists for booking (Clock, Time Entry) show active records and open projects only; Get, Update, Delete and filters list every record.

### Staff

| Resource | Operations |
|---|---|
| **Absence** | Create, Get, Get Many, Update, Delete |
| **Team** | Create, Get, Get Many, Update, Delete |
| **Co-Worker** | Get Current, Get, Get Many, Create, Update, Delete |
| **Work Time** | Get Many (work time intervals per day of a co-worker) |
| **Co-Worker Report** | Get (one co-worker), Get Many (all co-workers) |

- **Absences** are read per year (*0* means the current year) and can be filtered by co-worker, team, status and type. *Reduction of Overtime* is counted in hours, the other types in days. Approving needs the right to manage absences.
- **Co-Worker Report** returns target and actual hours, overtime and holidays, from the year down to single days depending on *Detail*.

### Other

| Resource | Operations |
|---|---|
| **API Request** | Send any request to `https://my.clockodo.com/api/…` with the node's credential |

Objects in *Query Parameters* become Clockodo filters, e.g. `{"filter": {"users_id": 5}, "sort": ["-name"]}` → `filter[users_id]=5&sort[]=-name`. *Split Into Items* turns the array in a response field (`data`, `entries`, …) into one item per entry.

## Clockodo Trigger

Starts the workflow when Clockodo sends a webhook event. Clockodo has no API to create webhooks, so you set it up once in Clockodo:

1. Add the **Clockodo Trigger**, choose the **events** and set a long random **token**. Publish (activate) the workflow.
2. In Clockodo open **Webhooks**, create a webhook for the event, paste the trigger's **production URL** and enter the same token.
3. Clockodo sends a validation request. It appears as an execution of the workflow with `event_name: "webhook.validation"` and a `secret`. Enter the secret in Clockodo to activate the webhook.

Repeat step 2 for every event; all webhooks can use the same URL and token.

| Events |
|---|
| Time entry created, updated, deleted, clock started, clock stopped |
| Absence created, updated, deleted, approved |
| Customer, project, subproject, service, lump sum service, team, co-worker created, updated, deleted |
| Project completed, project budget threshold reached |
| Holidays quota, holidays carryover, overtime carryover, nonbusiness group, work time change request created, updated, deleted |

- **Token check:** requests whose `token` differs from the trigger's token are answered with HTTP 401 and do not start the workflow. The token is removed from the output.
- **Fetch Record** (on by default) loads the current record the event is about and returns it as `record`; Clockodo only sends its ID. Deleted records and work time change requests cannot be loaded. If loading fails, the event is still emitted with `recordError`.
- Events that Clockodo sends but that are not selected on the trigger are acknowledged and ignored. Choose *Any Event* to receive everything.
- The validation request carries no token and is always emitted, so the secret can be read. Filter on `event_name` if the workflow must not handle it.

## Good to know

- **Times:** Clockodo works with UTC (`2026-11-03T08:00:00Z`). Times without an offset, e.g. from the date picker, are read in the **workflow's time zone** (settings of the workflow) and converted; times with an offset are converted directly. Responses are in UTC as well.
- **Co-workers:** wherever a co-worker can be chosen, an empty value means the user the credential belongs to. Acting for other co-workers needs the matching rights in Clockodo.
- **Additional Fields (JSON):** create and update forms accept further attributes in Clockodo's snake_case notation, e.g. `{"bill_service_id": "A-1"}`. They override the fields above.
- **Rate limits:** Clockodo limits requests per user (900 per minute, 2,250 per 15 minutes, 4,500 per hour, 20,000 per day). The node waits for `Retry-After` (or backs off exponentially) and retries up to three times.
- **Paging:** *Return All* reads every page with the largest page size Clockodo allows (up to 5,000 rows); a *Limit* requests only as many rows as needed.

## Development

Requires Node.js 24 or newer.

```bash
npm install
npm run dev        # starts n8n with the node loaded and rebuilds on changes
npm run lint       # n8n community node rules
npm test           # build + unit tests (no Clockodo account needed)
```

The code follows the structure of the n8n community node starter: `nodes/Clockodo/descriptions` holds the UI definitions, `nodes/Clockodo/actions` the operations per resource, `GenericFunctions.ts` the request, paging, query and date helpers, and `methods.ts` the searchable lists. Endpoints and fields follow the [Clockodo API reference](https://docs.clockodo.com/) (OpenAPI version 2026-10-23).

## Releasing

1. Update [CHANGELOG.md](CHANGELOG.md).
2. `npm version <patch|minor|major>` and `git push --follow-tags`.
3. The *Publish* workflow stages the version on npm and creates a GitHub release; approve the staged version on npmjs.com.

## License

[MIT](LICENSE.md)

Clockodo and the Clockodo logo are trademarks of Clockodo GmbH. They are used only to identify the service this node connects to. This project is not an official Clockodo product and is not affiliated with or endorsed by Clockodo GmbH.
