# VMDeck

[![CI](https://github.com/Orioko/vmdeck/actions/workflows/ci.yml/badge.svg)](https://github.com/Orioko/vmdeck/actions/workflows/ci.yml)

A fast self-hosted dashboard for [Proxmox VE](https://www.proxmox.com/en/proxmox-virtual-environment): what runs where, what is loaded, and what has just failed.

**[Try it in the browser →](https://orioko.github.io/vmdeck/)** The demo is a static page with 10,000 simulated machines. It needs no server, and nothing in it is real.

![Powering on three machines of a node with live task progress, then taking a snapshot of another one](docs/demo.gif)

- **Live inventory** of virtual machines and containers in one list: state, address, load and tags, with filters, search and links to any view.
- **A page for each machine** with its configuration and CPU, memory, network and disk history.
- **Backup status**: when each guest was last backed up, and which ones have no backup at all.
- **Snapshots**: take, roll back and delete them on the machine page.
- **Power actions** with a confirmation, for one machine or many, and an audit log of who did what.
- **Viewers and operators** with separate logins. The connection to Proxmox is read-only until you allow actions.
- **Telegram alerts** when a guest stops unexpectedly, a task fails or Proxmox does not answer.
- **Light on resources**: one small container, no database, no agents on the nodes.

VMDeck is an independent project, not affiliated with Proxmox Server Solutions GmbH.

## Connect to Proxmox VE

The server can read a real Proxmox VE cluster instead of the simulation. It polls the Proxmox API, compares the result with the previous one and streams the differences through the same event protocol. By default the connection is read-only: the server only sends `GET` requests, and the action buttons are hidden. [Power actions](#power-actions) are a separate opt-in.

1. Create a user and an API token with the `PVEAuditor` role on `/`. With privilege separation enabled, the token needs its own permission entry.
2. Copy `.env.example` to `.env` and fill in the URL and the token.
3. Add a user, start the dashboard and open http://localhost:4000:

```bash
docker compose run --rm dashboard node server/auth/cli.js add anna --role operator
docker compose up -d
```

`compose.yaml` takes the released image for amd64 and arm64, and builds it from the source if there is no release yet. Only `compose.yaml` and `.env` are needed on the server. Users and the audit log are kept in a volume. `DASHBOARD_VERSION` in `.env` pins a version; to update, run `docker compose pull && docker compose up -d`. For a self-signed Proxmox, mount its CA certificate as shown in `compose.yaml`. The dashboard listens on localhost only, see [Users and roles](#users-and-roles) before opening it to a network.

Or without Docker:

```bash
npm install
npm run build
npm run users -- add anna --role operator
node --env-file=.env server/index.js
```

| Variable | Default | Meaning |
| --- | --- | --- |
| `PROXMOX_URL` | | Address of any node, for example `https://pve.example.com:8006`. Without it the server runs the simulation |
| `PROXMOX_TOKEN_ID` | | `user@realm!token` |
| `PROXMOX_TOKEN_SECRET` | | Secret of the token; `PROXMOX_TOKEN_SECRET_FILE` reads it from a file |
| `PROXMOX_CA_FILE` | | CA certificate for a self-signed installation (`/etc/pve/pve-root-ca.pem` on a node) |
| `PROXMOX_INSECURE_TLS` | | `1` turns off certificate verification. Prefer `PROXMOX_CA_FILE` |
| `PROXMOX_POLL_INTERVAL_MS` | `5000` | Pause between polls |
| `PROXMOX_ALLOW_ACTIONS` | | `1` lets operators run power actions |
| `AUDIT_LOG_FILE` | `./data/audit.jsonl` | Where power actions are recorded |
| `HOST` | `127.0.0.1` | Address to listen on |

### Users and roles

Users live in the file named by `AUTH_USERS_FILE`; passwords are stored as scrypt hashes. A `viewer` can only look, an `operator` can also run actions, if the server allows them.

```bash
npm run users -- list
npm run users -- add bob --role viewer   # also changes the password or role
npm run users -- remove bob
```

Changes apply without a restart: a removed user, or one whose password changed, is signed out within seconds. Sessions are kept in memory, so a server restart signs everyone out.

| Variable | Default | Meaning |
| --- | --- | --- |
| `AUTH_USERS_FILE` | | Turns the login on |
| `AUTH_SESSION_HOURS` | `12` | How long a session lasts |
| `AUTH_COOKIE_SECURE` | | `1` always marks the cookie as `Secure`. Not needed behind a proxy that sends `X-Forwarded-Proto` |
| `AUTH_DISABLED` | | `1` allows a real inventory on a network address without this login, when a reverse proxy authenticates users |

The server speaks plain HTTP. To open it to a network, put it behind a reverse proxy with HTTPS that passes the original `Host` header and WebSocket upgrades. Without a login, a server connected to Proxmox refuses to listen on anything but localhost.

### Power actions

With `PROXMOX_ALLOW_ACTIONS=1` operators can power on, shut down, restart and force-stop guests, up to 100 at a time.

The token needs the `VM.PowerMgmt` privilege in addition to `PVEAuditor`. Assign both roles on the same path, because a role on `/vms` would replace the one inherited from `/`:

```bash
pveum role add DashboardOperator --privs VM.PowerMgmt
pveum acl modify / --users dashboard@pve --roles PVEAuditor,DashboardOperator
pveum acl modify / --tokens 'dashboard@pve!read' --roles PVEAuditor,DashboardOperator
```

- The server does not start with actions allowed unless the login is on, so every action has an author.
- The UI asks for confirmation before shutting down, restarting or forcing a stop, and before any action on several machines, and lists the machines it will affect.
- Each action is written to the audit log, one JSON object per line: who asked, for which guest, and whether Proxmox accepted it. The request is recorded before it is sent; if that fails, nothing is sent. The outcome of an accepted task is in **Recent tasks** and in the Proxmox task log.
- Proxmox sees one token for all users. **Started by** in Recent tasks shows the dashboard user instead.

Shutting down asks the guest system to stop, so it fails after a timeout if the guest does not react. **Force stop** cuts the power instead, and data the guest has not saved can be lost. It also works while a shutdown started from the dashboard is still waiting: that shutdown is cancelled (this needs a Proxmox VE version with the `overrule-shutdown` option, and does not apply to guests managed by HA). A guest that hangs during a restart can be forced once Proxmox gives up on the restart.

### Snapshots

The machine page lists the snapshots of a guest. With `PROXMOX_ALLOW_ACTIONS=1` operators can also take, delete and roll back to them; this is written to the audit log like power actions. The token needs one more privilege:

```bash
pveum role add DashboardSnapshots --privs VM.Snapshot
pveum acl modify / --users dashboard@pve --roles DashboardSnapshots
pveum acl modify / --tokens 'dashboard@pve!read' --roles DashboardSnapshots
```

A rollback discards everything written since the snapshot, and Proxmox powers the guest off for it without a shutdown. The dashboard offers to power it on again. The storage has to support snapshots, and some, such as ZFS, can only roll back to the newest one.

### Backup status

The list and the machine page show the age of the newest backup on any Proxmox storage, including Proxmox Backup Server. The **Filter by backup** list finds guests without a backup or with one older than a week. The page also says when a guest is not in any backup job. The dashboard does not create, restore or delete backups.

Proxmox hides backups from a token with only `PVEAuditor`, and the dashboard shows `—` rather than guess. To see them the token needs two more privileges:

```bash
pveum role add DashboardBackups --privs "VM.Backup Datastore.AllocateSpace"
pveum acl modify / --users dashboard@pve --roles DashboardBackups
pveum acl modify / --tokens 'dashboard@pve!read' --roles DashboardBackups
```

This adds to the roles the token already has. Proxmox has no privilege for only viewing backups: these two would also let someone who has the token create backups and take up storage space, so keep the token as safe as a password.

### Notifications in Telegram

The server can write to a Telegram chat when something goes wrong, also while nobody has the dashboard open:

- a guest stopped, and the Proxmox task log has no command for it. Shutting a guest down from the inside looks the same and is reported too;
- a task failed, with who started it and why;
- Proxmox has not answered for a minute.

There is one message per incident, and one more when the guest runs again or Proxmox is back.

1. Create a bot with [@BotFather](https://t.me/BotFather) and put its token in `.env` as `TELEGRAM_BOT_TOKEN`.
2. Open the bot in Telegram, press **Start**, and find the chat id:

```bash
npm run telegram -- chats
```

3. Put the id in `.env` as `TELEGRAM_CHAT_ID`, check it and restart the dashboard:

```bash
npm run telegram -- test
```

With Docker, the same commands are `docker compose run --rm dashboard node server/notifications/cli.js chats` and `… test`.

| Variable | Default | Meaning |
| --- | --- | --- |
| `TELEGRAM_BOT_TOKEN` | | Token of the bot; `TELEGRAM_BOT_TOKEN_FILE` reads it from a file |
| `TELEGRAM_CHAT_ID` | | Where to write: a chat id or `@channel` |

Messages contain names of guests, nodes and users and the errors Proxmox reports, and they pass through Telegram. Nothing is sent without these settings or in the simulation. What happens while the dashboard itself is not running is not reported.

Limitations: IP addresses of virtual machines need the QEMU guest agent and the `VM.GuestAgent.Audit` privilege.

## Interface

The layout follows the conventions of virtualization management consoles, so it feels familiar to the people who use them every day: an inventory tree (clusters and nodes with VM counts and error markers), a dense data grid with a selection toolbar (Power on / Shut down / Restart) and a right-click menu instead of per-row buttons, VM states as icon plus label, a collapsible **Recent tasks** panel, and full-width application alerts. Light and dark themes follow the system setting.

## How it works

The data changes on its own, operations take minutes, and a stale "Running" can lead an administrator to the wrong decision. The interface stays responsive with 10,000 machines and hundreds of updates per second. These are the problems behind that and how they are solved.

| Problem | Pattern | Where |
| --- | --- | --- |
| One socket per page, double reconnects, zombie timers | A single framework-agnostic socket client: exponential backoff with jitter, reconnect only from `close` | [`socketClient.ts`](src/realtime/socketClient.ts) |
| A half-open connection that looks fine but delivers nothing | Heartbeat: if nothing arrives within a timeout after a ping, the client drops the socket and reconnects | [`socketClient.ts`](src/realtime/socketClient.ts) |
| Hundreds of events per second → hundreds of renders | Buffer events and flush on the next frame or after 100 ms, whichever comes first (frames are throttled in covered windows); coalesce updates of the same VM | [`eventBuffer.ts`](src/realtime/eventBuffer.ts), [`events.ts`](src/realtime/events.ts) |
| Events lost between "load the list" and "subscribe" | Subscribe first, load the snapshot on every (re)connect, replay buffered events newer than the snapshot by sequence number | [`vmsSlice.ts`](src/store/vmsSlice.ts), [`useRealtime.ts`](src/realtime/useRealtime.ts) |
| Events lost on a live connection | Every event carries a `seq`; a jump means something was lost, and the client reloads the snapshot | [`sequence.ts`](src/realtime/sequence.ts), [`resync.ts`](src/store/resync.ts) |
| A table with 10,000 live rows re-rendering on every update | Each row subscribes to its own VM by id. The list the table sorts is rebuilt only when order-relevant fields change (state, a new snapshot), or once per second when sorting by a live metric | [`useVmList.ts`](src/hooks/useVmList.ts), [`VmRow.tsx`](src/components/VmTable/VmRow.tsx), [`vmsSlice.ts`](src/store/vmsSlice.ts) |
| Rendering 10,000 rows | Headless TanStack Table for sorting, TanStack Virtual for windowing, sticky header via `scrollMargin` | [`VmTable.tsx`](src/components/VmTable/VmTable.tsx) |
| Bulk actions on things the user cannot see | Actions apply only to selected rows that are visible; changing the inventory scope clears the selection; menu items are enabled only for states that allow the action | [`VmTable.tsx`](src/components/VmTable/VmTable.tsx), [`vmMenuItems.ts`](src/components/VmTable/vmMenuItems.ts) |
| Actions that are easy to trigger by mistake | Shutting down, restarting and every bulk action ask first and name the machines; only machines in a suitable state are sent, and the server checks again | [`actionPlan.ts`](src/components/VmTable/actionPlan.ts), [`ConfirmActionDialog.tsx`](src/components/VmTable/ConfirmActionDialog.tsx) |
| Long-running operations | Operations are tasks with progress; the UI shows "Queued…" and transitional states instead of optimistic results. A task event that arrives before the HTTP response is never overwritten by it, and a resync replaces the task list, so tasks that finished while offline do not stay "running" | [`tasksSlice.ts`](src/store/tasksSlice.ts), [`TasksPanel.tsx`](src/components/TasksPanel.tsx) |
| Sharing what you see | Scope, sorting, state and tag filters and search live in the URL; inventory navigation adds history entries, so Back works | [`viewState.ts`](src/viewState.ts), [`useViewState.ts`](src/hooks/useViewState.ts) |
| A snapshot request that fails | Retried automatically; if it still fails, an alert says the inventory may be out of date and offers a retry | [`requestJson.ts`](src/api/requestJson.ts), [`AppAlerts.tsx`](src/components/AppAlerts.tsx) |
| Finding machines by tag | Proxmox tags are part of the live inventory. Clicking a tag filters the list, the filter shows how many machines of the current scope have each tag, and the search looks in tags too | [`TagList.tsx`](src/components/TagList.tsx), [`tagOptions.ts`](src/components/VmTable/tagOptions.ts) |
| Alerts worth reading | A stopped guest is reported only after a check against the task log, so planned shutdowns, restarts and backups stay silent; messages that come together are joined, and kept while the network is down | [`incidents.js`](server/notifications/incidents.js), [`outbox.js`](server/notifications/outbox.js) |
| One machine in detail | A page per VM with its own URL: configuration, actions and CPU, memory, network and disk history. Charts show gaps where there is no data, work from the keyboard and have a table view | [`VmPage.tsx`](src/components/VmPage/VmPage.tsx), [`LineChart.tsx`](src/components/VmPage/LineChart.tsx) |
| Keyboard, mouse and context menus | Roving focus that follows the VM, not the row position, when a live sort reorders the list: arrows, Page Up/Down, Home/End, Space to select, Shift+arrows to extend, Ctrl+A, Ctrl+click and Shift+click, Shift+F10 or the Menu key for the context menu. Key handling is a pure function from a key press to a command | [`gridNavigation.ts`](src/components/VmTable/gridNavigation.ts), [`useGridFocus.ts`](src/components/VmTable/useGridFocus.ts), [`ContextMenu.tsx`](src/components/ContextMenu.tsx) |
| A demo that needs a backend | The mock API knows nothing about HTTP or sockets. A Node adapter serves it over `http` and `ws`; a Web Worker adapter serves the same code to the static build through `fetch`- and `WebSocket`-shaped objects, so the app has no demo branches | [`mockApi.js`](server/mockApi.js), [`transport.ts`](src/api/transport.ts), [`workerTransport.ts`](src/demo/workerTransport.ts) |
| A data source that goes away while the socket is fine | The server keeps the last inventory and reports the source as unreachable; the UI says how old the data is. Guests of an offline node are "Unknown", not "Powered off" | [`proxmoxApi.js`](server/proxmox/proxmoxApi.js), [`AppAlerts.tsx`](src/components/AppAlerts.tsx) |
| Testing real-time code | `mock-socket` with fake timers for reconnect and heartbeat logic; reducer tests for the snapshot/stream and task races; unit tests for keyboard commands, filters and menu rules; Playwright for what only a browser shows: focus, dialogs, login, reconnects | `*.test.ts`, [`e2e`](e2e) |

The status bar at the bottom shows events, store updates and row renders per second. Toggle **Batch events per frame** to compare: without batching every event becomes a store update; with it there is at most one per frame, however many events arrive. Thanks to per-row subscriptions the page stays responsive either way.

The **Simulate** links in the status bar break things on purpose:

- **disconnect** closes the socket on the server: watch the reconnect, the "inventory may be out of date" alert and the snapshot resync;
- **stalled connection** keeps the socket open but stops sending anything, including pongs: the heartbeat notices within a few seconds;
- **lost events** silently skips 25 events: the sequence check notices the gap and reloads the snapshot (see "Gap resyncs").

## Architecture

```
mock API (server/mockApi.js), served by Node (http + ws) or by a Web Worker in the demo build
  ├─ GET  /api/session        who is signed in; POST /api/login, /api/logout
  ├─ GET  /api/vms            snapshot { items, seq, backend, source }
  ├─ GET  /api/vms/:id/details, /api/vms/:id/metrics/hour|day|week
  ├─ GET  /api/tasks          active and recent tasks
  ├─ POST /api/actions        { action, vmIds } → tasks
  └─ WS   /ws                 { type, seq, payload } events: vm.created, vm.updated, vm.deleted, task.updated, source.updated

Proxmox backend (server/proxmox), same interface: poll ──► map ──► diff ──► events

browser
  socketClient ──► eventBuffer (per frame, coalesced) ──► one Redux action per flush
       │                                                        │
       └─ on every open: fetch snapshot + tasks ──► vmsSlice: replay events with seq > snapshot.seq
                                                                 │
                                         VmTable (TanStack Table + Virtual) ◄─┘
```

Every server event carries a monotonically increasing `seq`. The snapshot reports the `seq` it was taken at, so the client can tell which events are already included in it.

## Development

Requires Node.js 22.13+ or 24+ (see `.nvmrc`).

```bash
npm install
npm run dev
```

Open http://localhost:5173. The mock API runs on port 4000; Vite proxies `/api` and `/ws` to it.

The mock server can be tuned with environment variables:

| Variable | Default | Meaning |
| --- | --- | --- |
| `VM_COUNT` | `10000` | Number of generated VMs |
| `EVENTS_PER_SECOND` | `500` | Approximate rate of metric updates |
| `SNAPSHOT_DELAY_MS` | `300` | Artificial latency of `GET /api/vms`, to make the snapshot/stream race visible |
| `TASK_FAILURE_CHANCE` | `0.015` | Chance that a task fails, for each of its steps |
| `API_PORT` | `4000` | Port of the mock API |

To run without the Node server, with the backend in a Web Worker as in the live demo:

```bash
npm run dev:demo
```

The browser tests run the built app against the simulation: `npx playwright install chromium` once, then `npm run test:e2e`. `PLAYWRIGHT_CHANNEL=msedge` or `chrome` uses an installed browser instead.

Other scripts: `npm test`, `npm run typecheck`, `npm run lint`, `npm run format`, `npm run build`, `npm run build:demo`.

To try the simulation in a container:

```bash
docker build -t vmdeck . && docker run --rm -p 127.0.0.1:4000:4000 vmdeck
```

A release is a tag on `main` that matches the version in `package.json`, for example `v0.2.0`: GitHub Actions runs all checks, publishes the image and creates the release. `scripts/smoke-image.sh` checks the image itself.

## Stack

React 19, TypeScript, Redux Toolkit, TanStack Table, TanStack Virtual, Vite, Vitest, Playwright, mock-socket, ws, ESLint, Prettier.

## License

[MIT](LICENSE)
