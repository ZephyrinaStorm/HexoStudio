# Hexo Studio 1.1 — self-hosted release candidate

An original Hexo Development project for creating Discord bot workspaces and community websites. Each Discord application owner brings a dedicated bot token. Studio runs one Discord gateway client per active bot on YOUR hosting server, not on Discord's infrastructure. The catalog includes 205 individual command actions in 20 guild-only command groups. New bots and guilds start with zero registered commands. Only explicitly saved commands in enabled modules are synchronized to Discord. Studio does not register or remove global commands.

## Before public use

This package is a single-process starter/release candidate, not a hardened, audited equivalent of a commercial multi-tenant host. Unit and local HTTP tests are included. No live Discord token, OAuth app, provider keys, domain, or hosting account were provided, so live integration has not been verified. Test with a dedicated Discord application and private test server before onboarding public accounts.

There is no fixed signup/account count or per-account bot count. The operator should impose a sustainable concurrent worker limit via MAX_RUNNING_BOTS, rate limits, quotas and abuse policies, monitor CPU/RAM/disk/Discord API usage, and use process isolation/secret management, durable sessions, a production database, worker queues and operational security review when scaling. This version is single Node process with SQLite and in-memory sessions. Do not run several replicas against the same SQLite database.

## Deploy on Bot-Hosting.net or another Node host

1. Extract the archive. Upload all contents to the service's working directory (including package.json, package-lock.json, src, public and .env.example). Use Node.js **22.13+ or 24**. Set persistent storage for DATA_DIR. Do not upload node_modules from your computer.
2. Create a **separate OAuth application** in the [Discord Developer Portal](https://discord.com/developers/applications) for Studio authentication. In OAuth2, add this exact redirect:

   https://YOUR-HOSTNAME/auth/discord/callback

   The hosting domain must match PUBLIC_URL exactly. The OAuth application is for sign-in (identify scope); it does not supply a shared bot token.
3. Copy .env.example to .env (or set the equivalent host environment variables). Fill in PUBLIC_URL, DISCORD_CLIENT_ID and DISCORD_CLIENT_SECRET for the Studio OAuth application. Generate a stable master key privately:

       node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"

   Put the result in MASTER_KEY. Never publish it or tokens in GitHub. Losing this key prevents decrypting saved credentials. Keep it in a protected secret store, separate from data backups.
4. Set PORT to the port assigned by the host. DOMAIN_TARGET is the public host routing target. Set TRUST_PROXY=1 only if there is exactly one trusted reverse proxy, it strips/sets forwarded headers, and direct origin access is blocked. Otherwise leave 0.
5. Run these as **two separate commands**:

       npm ci
       npm start

   Startup command: npm start. See /health for a process check (not a live Discord health assertion). The host must support long-lived WebSocket connections to Discord, outbound API requests, HTTPS web traffic and persistent disk. If hosting does not allow arbitrary domains, custom domains will require a different HTTPS edge/proxy service.
6. Visit PUBLIC_URL and sign in. The browser must use HTTPS in production. The only HTTP exception is localhost for development. Accounts are opened when people complete Discord OAuth.

## For your users

- Create a separate Discord app and bot in the Developer Portal. The account signing into Studio must be the app owner (or actual team owner). Do not use a user account token. Other team members cannot enroll an app in this build.
- Enable Server Members and Message Content privileged intents in Developer Portal if you want welcome/leave, autoroles, invite attribution, message-content automod and counting to work. Tick the privileged intents checkbox in Studio only after enabling both in the portal. Discord may require privileged-intent approval for larger bots. Without the checkbox, commands, most basic modules, voice and reactions remain available but those privileged workflows cannot function fully.
- Connect the token in your dashboard and confirm that Studio may replace existing guild commands. The token is validated through the Discord application API with Bot authentication, encrypted with AES-256-GCM, and not returned to the browser. Use trusted hosting only: the operator controls the process and encryption key and can access secrets.
- Start the bot and use the Invite to Discord link. It requests no admin grant. The server operator must grant feature-specific permissions and move the bot role above any roles/members it needs to manage. Typical permissions: View Channels, Send Messages, Embed Links, Read Message History, Add Reactions, Manage Messages, Manage Roles, Manage Channels, Move Members, Connect, Moderate Members, Kick Members, Ban Members and Manage Server (invite tracking). Grant only what the enabled features need. Do not grant Administrator by default.
- Refresh the dashboard after the bot is online. Choose the desired guild, open Modules or Slash commands, select a module, tick the individual commands, tick Enable this module, and click Save & synchronize. Untick commands and save to remove them. Select all / Clear all apply only to the current module. All changes are guild-scoped. Sync guild commands reconciles the saved selections, not the full catalog. Existing guild commands for that same app that are not selected are removed, so use a dedicated bot. Any old global commands are untouched; remove those separately using the original application's tools if appropriate.
- Every module, including command-only modules, can be disabled. Disabling removes its entire guild command root and pauses new event-driven behavior, but preserves its saved command choices and module data. Re-enabling restores only that module's saved choices. An enabled module with zero selected commands has no visible root. If a guild has no selected commands, Studio sends an empty guild command list when required. A Discord /disable action (if explicitly selected) disables its module; re-enable it from the dashboard. A stale or global command cannot execute through Studio. A Discord synchronization failure leaves the desired selection saved, blocks removed actions, and displays a retry prompt. Discord clients may briefly show cached commands. Use the Sync guild commands button to retry.
- Use the slash command catalog for configuration details. Most interactive commands reply privately with embeds; public giveaway, poll, welcome, ticket and alert messages use embeds too. Automod and counting react or send embeds as appropriate.

## Upgrading from V1.0

1. Stop the old service; preserve your .env and DATA_DIR (including the SQLite database) and keep the same encryption master key. Back up these files securely.
2. Replace the application code and dependency manifests with V1.1, not the .env or data folder. Run npm ci, then npm start.
3. V1.0 deployed every command automatically. To honor explicit opt-in, V1.1 does **not** treat old module enabled flags as consent to deploy commands or resume module automation. On the first connection it reconciles each guild to zero selected commands, removing the previous guild commands. Previously stored module settings remain intact. This is intentional.
4. Select each affected guild and manually choose the commands and enable the modules you want. Verify the synchronized count in Studio. If Discord is unavailable, retry after fixing the connection. No global commands are removed.

## Module notes

| Module | Actions | Notes |
|---|---:|---|
| Moderation | 11 | Hierarchy checks, timeouts (not a legacy mute role), warnings, channel management. |
| Giveaways | 11 | Timed draws, join/leave by slash command, random selection, reroll. |
| AutoMod | 11 | Opt-in blocked words, links, mentions, flood detection; alert/delete/60-second timeout. Use /automod mode to optionally choose the alert channel. |
| AutoRoles | 11 | Join roles, optional delay, guarded role permissions. |
| Reaction Roles | 11 | Create a bot message, attach emoji-role mappings; use /reactionroles enable. |
| Leveling | 11 | Message XP, 60-second in-memory cooldown, leaderboards. |
| Polls | 11 | Multi-choice voting via slash command, results and reopen/close. |
| Temp VC | 11 | Set lobby, enable, join to spawn; claim when owner leaves, clean up empty rooms. |
| Invite Tracker | 11 | Best-effort invite-use comparison; vanity links, concurrent joins, expired invites may be unattributable. |
| Welcomer | 11 | Welcome and goodbye templates and channel settings. |
| Question of the Day | 10 | Scheduled prompts, configurable intervals. |
| Birthdays | 10 | Voluntary month/day only, UTC announcements, no birth year; Feb 29 announced in leap years. |
| Starboard | 10 | Reaction threshold links to original public-channel messages; does not copy restricted message content. |
| Counting | 10 | Sequential numbers, record, strict reset and scores. |
| Economy & Mini games | 10 | Virtual credits with no monetary value, cooldowns, transfers and free mini games. |
| Tickets | 10 | Private support channels, staff/owner access, guest permission management; closing deletes the channel. No transcript storage. |
| YouTube Alerts | 10 | Bring your own YouTube Data API v3 key, poll uploads. |
| Twitch Alerts | 10 | Bring your own Twitch client ID and secret, check live status. |
| Kick Alerts | 10 | Bring your own Kick developer client ID and secret, check live status. |
| Info | 5 | Help for selected commands, bot information, server information, member information and gateway latency. |
| **Total** | **205** | **20 guild command roots** |

See COMMANDS.md for the complete command reference. Module configuration commands require appropriate permissions; public self-service commands enforce their own access boundaries. All modules have an enable switch. Disabling a module does not undo prior Discord moderation actions or delete existing temporary rooms, tickets, messages, roles, or other saved data. Temporary rooms and tickets are real Discord channels; if a user deletes a bot or a worker crashes, manually inspect channels left behind. Bot deletion does not remove server roles/channels/messages. Event handling has best-effort behavior; races and platform errors may require retries.

## Provider credentials

Each user supplies their own API credentials in the private API Credentials page. The host does not supply common provider API keys. Provider APIs are queried from the worker, not from the browser. Outbound request destinations are fixed. Provider credentials are never returned by the API. Running the YouTube, Twitch or Kick commands requires configuring a target channel, creator(s) and module enablement. YouTube expects a UC channel ID, Twitch a login, Kick a numeric broadcaster user ID. YouTube polls roughly every 15 minutes and uses the latest upload as its first baseline. Twitch/Kick poll roughly every 3 minutes and notify for newly observed live sessions. Polling may drift due to provider rate limits, API downtime, the number of guilds, and host scheduling. This version uses polling, not provider webhooks; it may miss multiple uploads in a single poll and streams that start/end between checks. Get your own quota and comply with provider terms.

- [YouTube Data API](https://developers.google.com/youtube/v3)
- [Twitch Developers](https://dev.twitch.tv/)
- [Kick Developers](https://dev.kick.com/)

## Website builder

Each connected bot can have its own one-page community website. Choose title, headline, description, About section, colors, button, HTTPS logo/hero image URLs, and up to 30 gallery assets imported by URL. These images are rendered directly from user-provided URLs; Studio does not supply a user-site logo, rehost images, accept arbitrary code, or fetch URLs server-side. The user must have rights to display their images. Save a draft, preview, then publish at /sites/your-slug. Published pages use escaped content, restricted CSP and no custom scripts. Drafts and published sites share the same last-saved content; uncheck publish to take a page offline.

Custom domain:
1. Save the site, then claim the hostname, e.g. community.example.com.
2. In the user's domain DNS, create the generated TXT verification record: _hexo-verify.community.example.com with the exact value shown by Studio.
3. Add CNAME for the site hostname pointing to DOMAIN_TARGET, or use A/AAAA/ALIAS as directed by your hosting provider. Apex records depend on the registrar; CNAME at the apex may not be supported.
4. Click Verify TXT. Studio associates only verified hostnames with the user's published website, and checks verified TXT records hourly. A missing TXT disables the claim until reverified.
5. The operator must configure the host/proxy to accept the custom hostname, preserve Host, forward to Studio and provision valid TLS for it. **This software does not issue TLS certificates or change DNS for users**. Some Bot-Hosting plans/hostnames will not support this automatically. Do not route the dashboard or API on customer domains.

Use a separate public site origin in a future production architecture if adding richer user-generated HTML. In this version no arbitrary JavaScript/HTML is accepted; pages are static and escape text.

## Data & privacy

- Account records contain public Discord identity only (ID/name). OAuth code flow uses a transient state, short-lived callback session and server-side token exchange; OAuth access tokens are not stored. HttpOnly host-only SameSite=Lax cookies, anti-CSRF header and Origin checks protect API mutations. Sessions are memory-only and reset at restart.
- Bot secrets and alert credentials use AES-256-GCM with per-record random IVs and scoped AAD. Stored module state and site content are isolated by bot and guild, but are not individually encrypted; use encrypted disks/backups and restricted filesystem permissions. All dashboard bot lookup routes require ownership. Private tokens stay server-side. Do not enable request body logging, secret logging, or proxy query logging on OAuth callback.
- Deleting a bot via Settings stops its worker, cancels scheduled timers, and cascades deletion of its stored credentials, configurations, guild records, site and domain. SQLite secure_delete and WAL checkpoint are used, but SSDs, backups and external copies may retain data. Deleting account removes all associated bot data and revokes local sessions.
- Invalid/rotated Discord tokens and lost ownership stop the worker when detected. Discord does not reliably distinguish a token reset, API outage and external app deletion; Studio deliberately does not erase data from these ambiguous failures. The user can delete the platform bot to erase local records. Periodic ownership checks fail closed.
- Guild removal clears its saved state when a genuine guild removal is detected. Already-posted Discord messages, roles, channels, guild registrations, external provider records and backups are not deleted automatically. External image requests may be seen by their own host. Review the supplied privacy page, add operator contact, acceptable-use policy, deletion/backup schedule, reporting workflow and any required compliance disclosures before launch.
- Public hosting of other users' tokens carries meaningful risk. Keep this initial implementation private until you have completed a security and operational review. Master key must not be shared. Consider separate tenant worker processes, secure secret vault, ongoing abuse prevention and retention controls.

## Testing

    npm ci
    npm test

Tests validate command counts/Discord builder schemas, permission checking, tenant lookup, deletion cascade, provider request construction (mocked), site escaping and DNS claims, ownership checks, session helper behavior, and HTTP landing/auth gates. Test a real guild before release, including all module actions, gateway reconnect behavior, permission boundaries, token rotation, application transfer, Discord OAuth callback, custom domain TLS, and live provider quotas.

## File map

- src/server.js: HTTP routes, OAuth, sessions, API authorization, site routing.
- src/auth.js: Discord app ownership validation, sessions and constant-time state comparison.
- src/store.js: SQLite, encrypted credentials and deletion cascades.
- src/registry.js: 20 groups with exactly 205 available subcommands.
- src/command-plan.js: opt-in per-guild command plan, validation, and guild-only reconciliation.
- src/engine.js: Discord clients, embedded replies, module commands and event workers.
- src/providers.js: alert-provider API integrations.
- src/sites.js: site validation, safe renderer, and DNS verification.
- public/: original Hexo Studio landing page, dashboard and UI.
- test/: local automated tests.
