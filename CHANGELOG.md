# Hexo Studio V1.1

- No guild commands are registered by default.
- Manually choose or remove each command in the dashboard, independently per bot and Discord server.
- All modules can be enabled or disabled; disabling removes all of that module's registered commands and preserves selected names for re-enabling.
- New Info module: help, botinfo, serverinfo, userinfo, ping. 20 modules and 205 available subcommands total.
- The Discord guild command list is reconciled against saved selections on startup, guild join, or dashboard changes. Stale and global command interactions are blocked.
- Last-confirmed synchronization status, retry button, and local desired plan persist correctly when Discord is unavailable.
- Existing V1.0 settings remain, but modules and commands must be explicitly selected again after upgrading. No global command registration is touched.
