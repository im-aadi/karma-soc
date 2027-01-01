# KARMA SOC operator guide

[Back to KARMA SOC](../README.md) · [Desktop setup](#windows-desktop-edition) · [Background protection](#optional-background-protection) · [Sensor recovery](#boot-sensor-health)

## Event collection and privacy

The local collector reads System, Application, Defender and, when accessible, Security (4625 and 1102). It requests up to 250 recent records per channel over the previous 24 hours on startup, then polls after eight-second pauses with overlap and deduplication. Gaps or bursts can omit records. SQLite retains the latest 1,000 events. CPU and memory update every two seconds. File notifications cover the watch folder directly and can repeat.

Windows warnings map to Medium, errors to High, critical events to Critical. These are review priorities, not confirmations of compromise. Five Security login failures across this host in 60 seconds raise High. Log clearing is Critical. Restricted sources are flagged. Resolving alerts updates the local record only.

Keep the service on loopback. SQLite and exported JSON contain system metadata and monitored filenames in plaintext. Event messages and file contents are excluded. NumberTicker adapted from the Magic UI registry.

## Network by app
The installed boot task supplies bandwidth automatically. Only on a standalone Windows x64 setup without that task, start the server first. In another terminal in the project root run npm.cmd run meter and approve the Windows UAC request. The .NET Framework compiler builds AppMeter.exe from AppMeter.cs. Run once per server session. The reader stops when the server disconnects. Without it, the TCP list remains available and bandwidth is unavailable.

Windows ETW supplies sampled TCP and UDP transfer sizes and endpoints. The dashboard groups processes by name and includes idle established TCP connections. App details go to the local browser. Flagged peers are also recorded in SQLite with app name, IP and reason, and can appear in JSON exports. Rates can lag and brief activity can be missed. Adapter totals include other traffic and overhead.

## Connection map
The map uses Natural Earth geometry from world-atlas and local DB-IP City Lite data (December 2026, CC BY 4.0, https://db-ip.com/db/download/ip-to-city-lite). For a fresh setup or monthly refresh, decompress the City Lite MMDB to city.mmdb beside server.mjs and restart. Coordinates are approximate and can represent a proxy or CDN.
The server downloads https://feodotracker.abuse.ch/downloads/ipblocklist.json every five minutes without submitting peer addresses. Matches generate High alerts. The list expires after 30 minutes without refresh. Public TCP ports 23, 445, 3389, 5900 and 6379 generate Medium review alerts. Duplicate alerts are suppressed for 15 minutes per process name, IP and reason during a session. Port warnings alone never cause blocking.

## Firewall controls
From the map, select Block IP for a public peer, confirm the address, and approve Windows UAC. This creates persistent local inbound and outbound Windows Firewall block rules for all apps and profiles. Shared addresses can affect other services. The boot worker can also create these rules. Use Blocked IPs > Refresh rules and Unblock to remove the pair even if the peer is gone. The panel lists KARMA SOC persistent rules, not effective policy. Managed policy may override local rules. Changes are recorded in the event log.

## Optional background protection
The desktop installer leaves scheduled tasks unchanged. Review the [boot setup](../setup-boot.ps1), [boot task](../install-boot.ps1) and [desktop task](../install-desktop.ps1) scripts and their build prerequisites before enabling them. With both tasks configured, Task Scheduler runs two entries.

- KARMA SOC - Boot protection starts at system startup as SYSTEM from a read-only-to-user snapshot in C:\Program Files\Karma SOC. It watches live TCP/UDP transfer events, refreshes Feodo Tracker every five minutes and creates paired blocks only for matching public peers while the feed is at most ten minutes old. It has no HTTP endpoint. The protected directory holds the latest traffic sample and up to 200 worker events. The snapshot does not change with project edits.
- KARMA SOC - Desktop runs StartKarma.exe from the project root with standard privileges when the owner signs in. It hosts the loopback dashboard, alerts, Windows log collection, watched folder and network anomaly model. Keep the folder in place. Closing the browser is fine.

The owl tray menu opens the dashboard, tests alerts or mutes pop-ups. Desktop pop-ups are provided by the app itself. Browser alerts are separate and optional. No email, external messaging or changes to global notification settings. Recent unapplied guard events are imported on sign-in. Review alerts in the event log for missed or grouped notifications.

Disable auto-block from the dashboard with Windows approval. That choice persists, and existing blocks remain until explicitly unblocked. Removing a block does not permanently exempt an address from future detections after a reboot or re-enabling. Shared infrastructure can be affected. The fallback manual collector uses session-only protection if no boot worker is installed.

To stop automatic startup, disable both named tasks in Windows Task Scheduler as administrator. End running tasks there as well to stop immediately. Firewall rules persist until removed. For project changes, build with npm.cmd run build and restart only the Desktop task for server changes. Do not run another server on port 4173.

## Windows desktop edition

Launch KARMA SOC from its desktop or Start menu shortcut. The installed executable is in %LOCALAPPDATA%\Programs\KarmaSOC. The server and protection tasks configured separately continue to run when the window closes. On an already monitored PC, the window connects to the active server at 127.0.0.1:4173. It does not create another copy of your database.

The installer is release\KarmaSOC-Setup-1.15.0-x64.exe. Setup displays the ISC License and saves it in `%LOCALAPPDATA%\Programs\KarmaSOC\licenses\KARMA-SOC.txt`. It installs for the current Windows account and includes the collector runtime, dashboard, and city database. Windows x64 with Microsoft Edge WebView2 Runtime is required. On a new PC the desktop app can launch the bundled collector, using %LOCALAPPDATA%\KarmaSOC\Data for the SQLite file and watch folder. It does not silently grant Security log access or install administrator-level startup protection. Those require separate setup. The desktop uninstaller in Settings > Apps preserves user data and any previously configured monitoring tasks and rules.

Build from a trusted checkout with npm.cmd ci and a city.mmdb file in the project root, then run packaging\package.ps1 in a PowerShell environment permitting local scripts. This builds the executable and installer using the Windows .NET Framework compiler, WebView2 SDK and NSIS. Keep all files in release\app together. The EXE depends on the neighboring DLLs.

## Protection History
Open Protection History for confirmed automatic IP blocks across all dates. Search by app, PID, IP, protocol or reason. Export saves the filtered rows as JSON with UTC timestamps. The dashboard shows local times. Unblocking or resolving an event does not erase this record.

The boot worker archives successful actions in automatic-blocks.jsonl in its protected installation directory, including the app names and process IDs available at detection. Short-lived processes may appear by PID only. The dashboard keeps these records in a separate SQLite table, independent of event rotation. Manual blocks and failed attempts remain in Event log. Older retained automatic events without process context are marked App not recorded. These records can include sensitive addresses and app names. They are retained locally without automatic expiration.

## Trusted IPs and unblocking
Protection History shows current KARMA SOC rule status alongside each historical block. Unblock removes the current KARMA SOC rules for that address and retains history. It does not exempt the IP from future detections. Trust & unblock removes matching KARMA SOC blocks and prevents future automatic blocks for that exact public IPv4 or IPv6 address across all apps. Alerts continue. Other Windows Firewall policies still apply.

You can also enter a public address directly in Trusted IPs. Remove trust makes it eligible for future blocking again without immediately creating a block. Only trust addresses you control or recognize. Shared hosts and reassigned addresses can serve other apps later. There is no wildcard or subnet support.

The boot worker checks administrator-protected trust entries under the installed worker directory before creating a firewall rule, including before login. Standalone collectors without a boot worker store their own list in SQLite. Trust decisions are local and are never packaged with the installer.

## Permanent manual IP blocks
In Protection History, enter one public IPv4 or IPv6 address under Blocked IPs, choose Block permanently and confirm the Windows prompt. An active connection is not required. Windows stores the rules in PersistentStore for both directions and all profiles. Shared IPs can affect multiple services. Use Unblock to remove the rules. Trusted IPs must have trust removed first. Manual changes appear in Event log, separately from automatic block history.

## Internet access by app
In Network by app, expand File path, choose Block internet, confirm the path and approve Windows UAC. The persistent inbound and outbound rules apply to Windows Firewall's Internet scope for all profiles. Local connections can still appear. All processes using that executable path share the rule. Applications using additional helpers or a new path after an update may need separate rules.

Use the Blocked filter to find disconnected apps, then choose Unblock. Only KARMA SOC's app rules for that path are removed. Separate IP blocks and managed policies still apply. Use Refresh app rules after external changes. App requests accept only an identifier resolved from live executable paths, recently selected local programs or existing managed rules. Some shared system, security and collector processes, and processes without readable paths, are unavailable for blocking.

### Block an app before it runs
Select **Network by app > Choose app**. Search installed programs by name or path, or use **Browse for .exe** for a portable or unlisted program. Check the exact path, select **Block internet** and approve the Windows prompt. The picker never launches the selected file. It lists accessible executables from Windows AppsFolder, registered App Paths and application manifests. The collector rechecks the file before requesting approval. Reopen the picker if the selection is over 15 minutes old.

## Boot sensor health
The desktop collector shares a single heartbeat read between consumers for up to 250 ms, retries failed reads and rejects a cached heartbeat at 12 seconds or a sample over 16 seconds old. The dashboard reports unavailable data immediately. A continuing outage raises one High warning after 16 more seconds. The incident persists across collector restarts. A minute of healthy checks resolves open KARMA SOC boot sensor warnings and records an informational recovery in the event log. Existing block rules are unaffected.

The boot worker supervises Sensor.exe. When [sensor recovery](../configure-sensor-recovery.ps1) is configured, the Boot protection task has a one-minute recovery trigger with duplicate starts ignored. This protected task configuration is separate from the per-user dashboard installer. The collector may log a scheduler access error on standard Windows accounts. The protected trigger operates independently.

Sensor diagnostics are stored in sensor-health.jsonl beside events.sqlite. The previous log is kept as sensor-health.jsonl.1 after rotation at approximately 512 KiB. Times are UTC. Ages and durations are milliseconds. The log records read errors, stale samples, scheduler requests and recoveries without traffic payloads or remote addresses.

## System Health and software maintenance

Open **System Health** to see live sensor readings, Windows services, the diagnostic journal and recovery events. The device check reads Windows protection status and the local Windows Update cache. Results may be incomplete on restricted accounts.

**Third-party app security** refreshes on first use, when opening System Health with an inventory over six hours old, and every six hours while that view remains open. Windows Update supplies cached pending software updates with CVE IDs. A unique matching product name links the patch to the application. Severity applies to the patch as a whole. Unassessed means there is no matching notice in the available sources.

For app-specific findings, save a complete [Defender for Endpoint software vulnerability assessment](https://learn.microsoft.com/en-us/defender-endpoint/api/get-assessment-software-vulnerabilities) as a UTF-8 JSON array or a single response with a value array at `%LOCALAPPDATA%\KarmaSOC\assessment.json`. Create the folder if needed. Use a current snapshot for this device only, up to 8 MB and 20,000 rows. Replace the file to update the findings. KARMA SOC does not fetch it from your tenant. It checks the short device name, product name or package ID, installed version and publisher when supplied. Ambiguous entries are skipped. Review the report date before acting. The file modification date may differ from the assessment date. Deleting the file and refreshing removes imported findings from the latest inventory.

Use **Refresh apps** for installed third-party registrations and WinGet upgrade information. WinGet may refresh its configured catalog. No upgrades are installed. Unregistered programs, portable apps and software outside the catalog may have no result. An offered upgrade alone does not establish a security issue. The latest inventory stays in the local SQLite database.

**Open JSON report** displays existing findings from a separate report. Provide an array of objects with string fields named `app`, `advisory`, `severity` and optional `securityUpdate`. The viewer displays supplied values without assessing applicability or scanning the device. Limit the report to 2 MB and 2,000 entries. The report stays in memory until closed or the tab is left.

## Source and packaging

Use Node.js 26 on Windows x64 with npm, the .NET Framework compiler and Microsoft Edge WebView2. The source checkout excludes event databases, logs, credentials, local settings, dependency folders, geolocation data, development tools and compiled releases. Run npm.cmd ci and npm.cmd test before building. To package the desktop app, supply the DB-IP City Lite file described above and run packaging\package.ps1 from PowerShell. Review any scheduled task scripts separately before enabling boot protection. The desktop installer does not provision a privileged boot task.

The startup cue is an original sound created using OpenAI Sound and edited for the owl reveal.
