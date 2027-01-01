<p align="center"><img src="packaging/karma.png" width="100" alt="KARMA SOC owl"></p>
<h1 align="center">KARMA SOC</h1>
<p align="center">An open-source Windows security dashboard for investigating alerts, tracing app connections and managing firewall rules.</p>

<p align="center">
  <a href="https://github.com/im-aadi/karma-soc/releases/download/v1.14.1/KarmaSOC-Setup-1.14.1-x64.exe"><img src="docs/images/download-windows.svg" width="300" alt="Download KARMA SOC 1.14.1 for Windows x64"></a>
</p>
<p align="center">
  <a href="https://github.com/im-aadi/karma-soc/releases/tag/v1.14.1">v1.14.1 release notes</a> ·
  <a href="#installation">Verify and install</a> ·
  <a href="docs/operations.md">Operator guide</a> ·
  <a href="LICENSE">ISC License</a>
</p>

![Security overview showing event counts, open alerts and network traffic](docs/images/overview.png)

*All screenshots show the KARMA SOC dashboard with simulated activity to protect device and network privacy.*

## Features

| Dashboard view | What you can do |
| --- | --- |
| **Open alerts** | Investigate failed sign-ins, cleared security logs and Defender warnings. Resolve alerts after review. |
| **Event log** | Search Windows events and watched-folder activity, then export records as JSON. |
| **Network by app** | See which processes connect to each IP, compare bandwidth and block or restore internet access for an executable. |
| **Protection History** | Look up the app, address, time and reason for an automatic block. Unblock an IP or mark it as trusted. |
| **Settings** | Customize the owl animation, startup sound and volume. |

### Live connection map

Follow an animated route from your PC to a remote address. Red routes highlight connections worth investigating. IP locations are approximate and may point to a proxy or content delivery network.

![World map showing active routes and a flagged connection in red](docs/images/map.png)

**How blocking works** — With auto-block enabled, KARMA SOC checks public addresses against a fresh Feodo Tracker feed and skips trusted IPs. Unusual traffic and port warnings alone trigger review only. You can also block a specific IP manually while it is offline.

### System Health

Check when each sensor last reported, inspect Windows services and follow automatic recovery attempts in the diagnostic journal.

![System Health showing sensor status and background services](docs/images/health.png)

**Third-party app security** pairs installed apps with pending Windows Update notices and existing Defender for Endpoint findings. Search by CVE, filter by severity and review suggested fixes alongside WinGet upgrades. [Coverage and report setup](docs/operations.md#system-health-and-software-maintenance)

## Installation

1. Download the [Windows x64 installer](https://github.com/im-aadi/karma-soc/releases/download/v1.14.1/KarmaSOC-Setup-1.14.1-x64.exe) (63.6 MiB). The desktop app requires Microsoft Edge WebView2 Runtime.
2. **The installer is unsigned.** Open PowerShell in the download folder and check the file against the SHA-256 value below. Stop if the result is `False`.
3. Review the ISC License in Setup, finish installation, launch **KARMA SOC** from Start and open **System Health** to check which sensors are available.

```powershell
$expected = 'c35d1795d094201ad1be307eb71e7b990a29536a3cd6419a7a92b4a41c5d082b'
(Get-FileHash .\KarmaSOC-Setup-1.14.1-x64.exe -Algorithm SHA256).Hash -eq $expected
```

Windows Security log access, per-app bandwidth collection and boot protection may require separate setup. Firewall changes prompt for administrator approval. See the [operator guide](docs/operations.md) for permissions, background tasks and data retention.

## Run from source

Use Windows x64 and Node.js 26. From PowerShell, run the following commands.

```powershell
git clone https://github.com/im-aadi/karma-soc.git
cd karma-soc
npm.cmd ci
npm.cmd test
npm.cmd start
```

Open [the local dashboard](http://127.0.0.1:4173). Keep the server on loopback. Local databases and exports can contain IP addresses, application names and filenames.

For map coordinates, follow the [City Lite setup instructions](docs/operations.md#connection-map). The desktop installer includes the database. Natural Earth supplies the map geometry via world-atlas. IP geolocation data comes from [DB-IP City Lite](https://db-ip.com/db/download/ip-to-city-lite) ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)).

## License

KARMA SOC is available under the [ISC License](LICENSE). You can use, modify and distribute the software, including commercially, as long as you keep the copyright and permission notices in all copies.

Setup saves the license in `%LOCALAPPDATA%\Programs\KarmaSOC\licenses\KARMA-SOC.txt`. Third-party components and datasets retain their own licenses. See the [operator guide](docs/operations.md) for credits and data sources.
