# Uptime Sentinel

Uptime Sentinel uses two Grafana plugins to measure how quickly two alert rules detect HTTP slowdowns and outages and how often they raise false alarms.

**Developed by Sefa İsmail Zeybek** · Individual Final Project

MIS 233.01 – Advanced Web Development · Boğaziçi University · Fall 2026

**Demo video** · Link pending

**GitHub repository** · [mis233-final-project](https://github.com/sefazeybek/mis233-final-project)

---

## 1. Project Overview

A single slow response can trigger a false alarm. Waiting for more evidence can delay a useful warning. I built Uptime Sentinel to measure that trade-off using requests to a local HTTP service.

- **Rule A** raises an alarm on the first slow or failed request.
- **Rule B** waits for N consecutive slow or failed requests.

I used a 1000 ms threshold and N = 3. The measurement service checks the demo API every two seconds. I can inject a single spike, a sustained slowdown or an HTTP 503 outage and compare the alarms with the recorded incident labels.

![Uptime Sentinel dashboard showing a spike, a slowdown and the rule comparison table](docs/screenshots/dashboard.png)

*In this five-minute window, both rules detected the slowdown. Rule A also flagged the isolated spike. Rule B avoided that false alarm and detected the slowdown four seconds later.*

## 2. Project Architecture

I split the project into three components so I could test data collection, data conversion and alert logic separately.

| Component | Responsibility |
|---|---|
| Grafana panel plugin | Visualises response times, calculates summary statistics and compares alert rules. |
| Grafana data source plugin | Retrieves measurements from the REST API and converts them into Grafana data frames. |
| Measurement server | Provides a controllable demo API, collects HTTP measurements and exposes the recorded data. |

### Data flow

```mermaid
flowchart TD
    A["Demo API · Port 3100"]
    B["Measurement Collector · Every 2 seconds"]
    C[("measurements.jsonl")]
    D["Measurement REST API · Port 3200"]
    E["Grafana Data Source Plugin"]
    F["Uptime Sentinel Panel"]
    G["Rule A · First slow measurement"]
    H["Rule B · Consecutive slow measurements"]
    I["Rule Comparison Table"]

    B -->|"GET /health"| A
    A -->|"HTTP response"| B
    B -->|"Record measurements"| C
    C -->|"Read recorded data"| D
    E -->|"Request selected time range"| D
    D -->|"JSON response"| E
    E -->|"Grafana data frame"| F
    F --> G
    F --> H
    G --> I
    H --> I
```

Grafana runs inside Docker, while the measurement services run on the host machine.

The data source uses Grafana's proxy to communicate with the measurement API through `http://host.docker.internal:3200`.

## 3. Requirements

The project was developed and tested using the following environment.

| Tool | Development environment |
|---|---|
| Operating system | Windows 11 with WSL 2 and Ubuntu |
| Grafana | 13.2.4 |
| Node.js | 26.15.0 |
| npm | 11.21.3 |
| Container environment | Docker Desktop with Docker Compose |
| Version control | Git |

The commands below use Bash and curl. On Windows, run them inside Ubuntu. Enable WSL integration in Docker Desktop and install Node.js and npm inside Ubuntu.

The following ports should be available.

| Port | Service |
|---|---|
| 3000 | Grafana |
| 3100 | Demo API |
| 3200 | Measurement API |

## 4. Installation and Running the Project

### Step 1 – Download the project

For a ZIP submission, extract the archive, open the folder containing this README in a terminal and continue with Step 2.

To clone the project from GitHub, run the following commands.

```bash
git clone https://github.com/sefazeybek/mis233-final-project.git mis233-final-project
cd mis233-final-project
```

### Step 2 – Build the data source plugin

Run this from the project root.

```bash
cd sefazybk-uptimesentineldatasource-datasource
npm ci
npm run build
cd ..
```

### Step 3 – Build the panel plugin

```bash
cd sefazybk-uptimesentinel-panel
npm ci
npm run build
cd ..
```

Both plugins need to be built before starting Grafana.

### Step 4 – Start the demo API

Open a separate terminal in the project root.

```bash
npm ci --prefix sentinel-server
node --watch sentinel-server/demo-api.mjs
```

Keep this terminal running.

Check the demo API at the following address.

```text
http://localhost:3100/health
```

### Step 5 – Start the measurement service

Open another terminal in the project root.

```bash
cd sentinel-server
node --watch sentinel.mjs
```

Keep this terminal running as well.

The service measures the response time of the demo API every two seconds and stores the measurements in a local JSON Lines file.

The measurement API exposes these endpoints.

```text
http://localhost:3200/api/health
http://localhost:3200/api/measurements
```

### Step 6 – Start Grafana

Make sure Docker Desktop is running.

Run this from the project root.

```bash
cd sefazybk-uptimesentinel-panel
docker compose up -d grafana
```

Open [http://localhost:3000](http://localhost:3000) in a browser.

Navigate to **Dashboards → Uptime Sentinel** or [open the provisioned dashboard](http://localhost:3000/d/a538aeff-5a8a-42a5-901c-938d896fdd6f/uptime-sentinel).

The development configuration automatically provisions the data source and dashboard. Both plugins are loaded through the panel project's Docker Compose configuration.

There is no need to start a second Grafana container from the data source plugin directory.

The dashboard uses the following default settings.

| Setting | Default value |
|---|---|
| Time range | Last 15 minutes |
| Dashboard refresh | Off (WebSocket streaming enabled) |
| Live streaming | Enabled on the provisioned dashboard |
| Stream URL | `ws://localhost:3200/api/stream` |
| Measurement interval | 2 seconds |
| Target | demo-api |
| Slow threshold | 1000 ms |
| Rule B consecutive count | 3 |
| Ground-truth labels | Enabled |
| Incident highlighting | Enabled |

Allow a few seconds for the first measurements to appear. I selected **Last 5 minutes** for the dashboard screenshots to make the two events easier to see.

### Stopping the project

Press `Ctrl + C` in both Node.js terminals.

Stop Grafana from the panel plugin directory.

```bash
docker compose stop
```

## 5. Running the Experiment

The demo API supports three controlled scenarios and a reset command.

| Endpoint | Behaviour | Purpose |
|---|---|---|
| `/chaos/spike?ms=1500` | Delays the next monitored request | Simulate an isolated spike |
| `/chaos/slow?ms=1200` | Delays requests until reset | Simulate a sustained slowdown |
| `/chaos/outage` | Returns HTTP 503 on subsequent health checks until reset | Simulate an outage |
| `/chaos/reset` | Restores normal operation | End a scenario |

I count slowdowns and outages as target incidents. An alarm on an isolated spike counts as a false alarm.

The maximum injected delay is 4000 ms. This leaves a margin before the collector's 5000 ms timeout. The API rejects a spike during an active slowdown or outage with HTTP 409.

### Reproducing the experiment

With Grafana and both Node.js services running, run this script in a separate terminal.

```bash
curl -sS 'http://127.0.0.1:3100/chaos/spike?ms=1500'
echo
sleep 8

curl -sS 'http://127.0.0.1:3100/chaos/slow?ms=1200'
echo
sleep 12

curl -sS 'http://127.0.0.1:3100/chaos/reset'
echo
```

The first command adds 1500 ms to the next request. Eight seconds later, the second command adds 1200 ms to each request for about 12 seconds. If you interrupt the script during the slowdown, run `curl -sS http://127.0.0.1:3100/chaos/reset` to restore normal operation.

Keep the dashboard open during the experiment. The chart and comparison table update automatically.

For a clean comparison, make sure earlier injected incidents are outside the selected time range.

### Observed results

I obtained the following results during a local experiment using a threshold of 1000 ms and three consecutive measurements for Rule B.

| Rule | Alarms | Detected | Missed | False alarms | Mean detection delay |
|---|---:|---:|---:|---:|---:|
| Rule A | 2 | 1/1 | 0 | 1 | 0.0 s |
| Rule B | 1 | 1/1 | 0 | 0 | 4.0 s |

### Interpretation

Rule A raised an alarm on the first slow sample and also flagged the isolated spike. The 0.0 s delay is measured from that first affected sample. The displayed result may appear slightly later due to measurement and network timing.

Rule B ignored the isolated spike and detected the sustained slowdown approximately four seconds later.

Since measurements are taken every two seconds, Rule B needed two additional measurements before raising an alarm.

This experiment illustrates the trade-off between detection speed and false alarm reduction. The results depend on the selected threshold, measurement interval and duration of the slowdown.

A shorter slowdown may be missed completely by Rule B.

### Reproducing the HTTP 503 outage

I ran this experiment separately. With both services running, use a free terminal and select a dashboard window that contains only this scenario.

```bash
base=http://127.0.0.1:3100
curl -fsS "$base/chaos/reset"
sleep 4
curl -fsS "$base/chaos/outage"
curl -i "$base/health"
sleep 12
curl -fsS "$base/chaos/reset"
sleep 4
```

The manual health check should return HTTP 503 with `chaos` set to `outage`. If interrupted, run `curl -sS http://127.0.0.1:3100/chaos/reset`.

In my 12-second run, the collector recorded six failed requests. Each returned in 1–3 ms. The purple band marks the outage and each red × marks a failed request, including failures without an incident label.

| Rule | Alarms | Detected | Missed | False alarms | Mean detection delay |
|---|---:|---:|---:|---:|---:|
| Rule A | 1 | 1/1 | 0 | 0 | 0.0 s |
| Rule B | 1 | 1/1 | 0 | 0 | 4.0 s |

![Six failed health checks during an HTTP 503 outage with both alarm markers](docs/screenshots/outage.png)

## 6. Alert Rules and Evaluation Method

### Rule A – First slow or failed request

Rule A fires on the first request that exceeds the threshold or has `ok = false`. A fast HTTP 503 response qualifies even when its latency is below the threshold.

This example uses a threshold of 1000 ms.

```text
Response times:  42    1250    1230    1240    45
Rule A alarm:     -      A       -       -      -
```

### Rule B – Consecutive slow or failed requests

Rule B fires when N consecutive requests are slow, failed or a mix of both.

This example uses the same measurements with a threshold of 1000 ms and N = 3.

```text
Response times:  42    1250    1230    1240    45
Rule B alarm:     -      -       -       B      -
```

Each rule raises at most one alarm per uninterrupted sequence of slow or failed requests. Rule B only raises an alarm if the period lasts for at least N samples.

A normal measurement resets the consecutive count. A gap of more than six seconds between measurements also resets the streak.

### Ground-truth labels

The rules use only `responseMs` and `ok` to judge each request. Timestamps determine the order and gaps. I use the labels to score alarms afterwards.

| Recorded `chaos` value | Interpretation |
|---|---|
| `spike` | Isolated delay |
| `slowdown` | Sustained delay |
| `outage` | Controlled HTTP 503 outage |
| `null` or empty | No recorded injection label |

When an unlabelled request fails, the panel classifies it internally as `failure`. Its alarm remains visible and contributes to the alarm count. The panel excludes it from detections, misses, false alarms and delay calculations, and shows a note below the table.

### Evaluation metrics

| Metric | Definition |
|---|---|
| Alarms | Total number of alarms raised by a rule |
| Detected | Number of labelled slowdowns and outages containing at least one alarm |
| Missed | Number of labelled slowdowns and outages with no alarm |
| False alarms | Alarms on spikes or outside target incidents, excluding unlabelled failures |
| Mean detection delay | Average time between the first affected measurement and the first alarm of each detected incident |

Detection delay is calculated from the first affected measurement, so it is limited by the measurement interval.

If ground-truth labels are disabled, the panel can still calculate alarms, but incident-based scoring is unavailable.

If no incident has been detected, the mean detection delay is displayed as a dash.

## 7. Implemented Features

### 7.1 Panel Plugin

Plugin ID: `sefazybk-uptimesentinel-panel`

The panel reads the first data frame returned by Grafana. It displays the following information.

- Number of measurements in the selected time range
- Median response time
- Slowest response time
- Percentage of measurements above the threshold
- Number of failed requests
- Response time chart with a configurable threshold line
- Highlighted incident periods
- Alarm markers for Rule A and Rule B
- Rule comparison table

I used the median as a summary statistic because a small number of unusually slow requests can have a large effect on the arithmetic mean.

Median, maximum latency and the percentage above the threshold use successful requests only. When all requests fail, these three cards show a dash. The measurement count includes all requests and the failed request card counts failures separately.

#### Panel configuration

| Option | Description | Default |
|---|---|---|
| Slow threshold (ms) | Response time above which a measurement is considered slow | 1000 |
| Rule B consecutive slow or failed requests | Number of consecutive slow or failed requests required by Rule B | 3 |
| Show injected incidents | Enables or disables incident highlighting | Enabled |

Use the slider to choose between 2 and 10 consecutive slow measurements for Rule B. Incident highlighting requires **Ground-truth labels** in the query editor.

![Uptime Sentinel panel configuration](docs/screenshots/panel-options.png)

*With a 1000 ms threshold and a count of three, Rule A marks both events. The green B marker appears on the third slow measurement of the sustained slowdown.*

#### Interactivity

- Click a measurement to inspect its timestamp, response time, HTTP status, incident label and alarms.
- Click an alarm marker to inspect the corresponding measurement.
- Nearby markers for the same rule are grouped to reduce overlap. For example, **A×2** represents two Rule A alarms.
- Repeated clicks on a grouped marker cycle through its alarms.
- Hover over an alarm marker to see its timestamp information.
- Change the threshold or consecutive count to compare different rule configurations.
- Change the Grafana time range to inspect historical measurements.

![Interactive measurement details](docs/screenshots/interaction.png)

*I clicked the Rule B marker at 13:36:16. The request took 1255 ms and returned HTTP 200. The slowdown label explains why a successful request still triggered an alarm.*

The chart avoids connecting measurements across long gaps. Summary cards rearrange themselves on narrow panels, and the comparison table supports horizontal scrolling.

The panel uses Grafana theme colours and displays **Developed by Sefa İsmail Zeybek** inside the plugin.

### 7.2 Data Source Plugin

Plugin ID: `sefazybk-uptimesentineldatasource-datasource`

I developed a separate Grafana data source plugin to retrieve measurements from the REST API.

The plugin requests measurements through Grafana's proxy and converts the JSON response into one data frame per visible query.

#### Configuration

| Setting | Value |
|---|---|
| Data source name | Uptime Sentinel |
| UID | `uptime-sentinel` |
| API URL | `http://host.docker.internal:3200` |
| Access | Proxy |

Open **Connections → Data sources → Uptime Sentinel** and click **Save & test**. The plugin checks `/api/health` and expects the status `ok`. The configuration page also displays **Developed by Sefa İsmail Zeybek**.

![Uptime Sentinel data source settings with a successful API connection](docs/screenshots/datasource.png)

*Grafana connected to the measurement API on port 3200 through the Docker host address.*

#### Query editor

| Parameter | Description |
|---|---|
| Target | Filters measurements by the monitored target |
| Ground-truth labels | Includes or excludes the `chaos` column |

In **Explore**, select **Uptime Sentinel**, leave **Target** set to `demo-api` and click **Run query**. After the experiment, sort `responseMs` in descending order to bring the slowest requests to the top.

![Grafana Explore showing demo-api measurements sorted by response time with spike and slowdown labels](docs/screenshots/query-editor.png)

*The 1.54 s request was an isolated spike. The next six rows belong to the sustained slowdown. All seven returned HTTP 200.*

For each query execution, the plugin fetches the selected time range once and filters the results by target locally. It skips hidden queries and makes no request if all queries are hidden. A blank target falls back to `demo-api`.

#### Data frame structure

| Field | Type | Description |
|---|---|---|
| `time` | Time | Measurement timestamp |
| `responseMs` | Number | Response time in milliseconds |
| `ok` | Boolean | Request success |
| `status` | Number | HTTP status code |
| `error` | String | Error message, if available |
| `chaos` | String | Optional ground-truth label |

#### Error handling

The plugin handles missing API addresses, unexpected health responses, API errors and connection failures.

For HTTP 502, 503 or 504, the plugin displays the following message.

> Grafana could not reach the Uptime Sentinel API. Is sentinel.mjs running?

![Grafana connection error asking whether sentinel.mjs is running](docs/screenshots/datasource-error.png)

*I stopped `sentinel.mjs` and ran **Save & test** again with the same URL. The message identifies the service to check.*

To restore the connection, restart `sentinel.mjs` as described in Step 5 and click **Save & test** again.

### 7.3 Measurement API

| Endpoint | Description |
|---|---|
| `GET /health` | Health endpoint of the monitored demo API on port 3100 |
| `GET /api/health` | Health endpoint of the measurement API on port 3200 |
| `GET /api/measurements` | Returns recorded HTTP measurements |
| `GET /api/measurements?from=<ms>&to=<ms>` | Returns measurements within a specified time range |

The `from` and `to` parameters use Unix timestamps in milliseconds.

A single measurement has the following JSON format.

```json
{
  "time": "2026-12-10T17:20:02.000Z",
  "target": "demo-api",
  "responseMs": 1250,
  "status": 200,
  "ok": true,
  "chaos": "slowdown",
  "error": null
}
```

### 7.4 WebSocket Live Streaming

I added WebSocket support so that the dashboard can receive new measurements without waiting for a scheduled refresh.

The measurement service saves each record to disk and broadcasts it to connected clients using the `ws` package. The REST API and WebSocket server share port 3200.

| Setting | Value |
|---|---|
| WebSocket endpoint | `ws://localhost:3200/api/stream` |
| Measurement interval | 2 seconds |
| Server heartbeat | 30 seconds |
| Reconnection delays | 1, 2 and then 5 seconds |
| Dashboard automatic refresh | Off |

#### Combining historical and live measurements

When Live is enabled and the selected time range ends at now, the data source opens a WebSocket connection and retrieves historical measurements through REST.

Incoming measurements are merged with the existing records using their timestamp and target. The data source removes duplicates, sorts measurements chronologically and discards records outside the selected time window.

The data source uses an RxJS Observable to deliver updated Grafana data frames. Closing the subscription also closes the connection and clears its timers.

Historical queries and queries with Live disabled continue to use REST.

#### Live experiment

I tested all three scenarios while automatic dashboard refresh was disabled. I introduced an isolated spike, a sustained slowdown and an HTTP 503 outage.

![Live WebSocket dashboard showing three controlled incidents](docs/screenshots/websocket-live.png)

The dashboard displayed 150 measurements in a five-minute window, including six failed requests.

| Rule | Alarms | Detected | Missed | False alarms | Mean detection delay |
|---|---:|---:|---:|---:|---:|
| Rule A | 3 | 2/2 | 0 | 1 | 0.0 s |
| Rule B | 2 | 2/2 | 0 | 0 | 4.0 s |

Both rules detected the slowdown and the outage. Rule B avoided the false alarm caused by the isolated spike.

#### Connection loss and recovery

I stopped the measurement service while keeping the dashboard open. The connection indicator changed to orange and the previously received measurements remained visible.

![Dashboard waiting for the WebSocket connection](docs/screenshots/websocket-reconnecting.png)

After I restarted the service, the dashboard reconnected automatically and received new measurements without a manual refresh.

![WebSocket connection restored with a visible measurement gap](docs/screenshots/websocket-recovered.png)

The gap in the chart represents the period when the collector was stopped. No measurements were generated during that interval.

If the WebSocket connection is unavailable, the client also attempts to retrieve measurements through REST. This fallback requires the REST API to remain reachable.

## 8. Testing and Code Quality

I used Jest for unit testing and Playwright with Grafana's plugin testing tools for browser-based testing.

### Test results

| Component | Unit tests | Browser tests |
|---|---:|---:|
| Panel plugin | 11/11 | 4/4 |
| Data source plugin | 17/17 | 6/6 |
| **Total** | **28/28** | **10/10** |

All 38 project-specific tests passed during local testing.

The Playwright runs also included two successful Grafana authentication setup checks.

### Panel unit tests

I tested the following panel behaviours.

- Immediate detection by Rule A
- Detection after three consecutive measurements by Rule B
- Prevention of repeated alarms during a slow period
- Consecutive count reset after measurement gaps
- False alarm handling for isolated spikes
- Detection delay calculation
- Missed short slowdowns
- Rule A on the first fast HTTP 503 response
- Rule B on the third consecutive failed request
- Detection and delay for a labelled outage
- Alarm generation without scoring for unlabelled failures

### Data source unit tests

I tested the following data source behaviours.

- Conversion of REST API measurements into Grafana data frames
- Target filtering
- Optional ground-truth labels
- Empty API responses
- Hidden queries
- Multiple queries using a single API request
- Helpful error messages for an unreachable API

### Browser tests

I checked the following behaviours in Chromium.

- Developer name visibility inside the panel
- Rule comparison table visibility
- Changes to the threshold option
- API URL configuration
- Successful connection to the measurement API
- Error handling for an unavailable API
- Default query settings
- REST API data conversion using controlled test data
- Removal of the chaos column when labels are disabled

### WebSocket tests

I added ten unit tests covering the following behaviours.

- Accepting live measurements within the clock tolerance
- Rejecting measurements beyond the clock tolerance
- Duplicate removal when combining REST and WebSocket measurements
- Chronological ordering
- Time window filtering
- Preserving different targets with identical timestamps
- Opening the configured WebSocket connection
- Receiving a live measurement
- Reconnecting after a disconnection
- Closing the connection and cancelling timers after unsubscribe

I also added a Playwright test that supplies controlled REST and WebSocket responses. It verifies that the panel updates its measurement count and response time without refreshing the page.

### Running the tests

Run the commands below in each plugin directory (`sefazybk-uptimesentinel-panel/` and `sefazybk-uptimesentineldatasource-datasource/`) after installing its dependencies with `npm ci`.

```bash
npm run test:ci
npm run typecheck
npm run lint
npm run build
```

Before running the browser tests, start Grafana and both Node.js services.

Install Chromium from a plugin directory. On Ubuntu, install its system dependencies as well. The second command may prompt for an administrator password.

```bash
npx playwright install chromium
npx playwright install-deps chromium
```

Run the browser tests separately in each plugin directory.

```bash
npm run e2e
```

Both plugins passed the TypeScript checks, ESLint checks and production builds during development. The TypeScript source files were formatted with Prettier.

### An issue discovered during testing

While writing the browser tests, I noticed that the Target input could appear empty when the data source was selected in a new panel.

The data source already used `demo-api` as its fallback target, but the query editor did not display that value.

I updated the query editor to use the same default target. The browser test now checks that the input displays the expected value.

I also used controlled API responses in the browser tests so that testing incident labels does not depend on whether a real slowdown happens to be present in the selected time range.

## 9. Bonus Features

The following table summarises the features I implemented for bonus consideration and provides direct links to the relevant source files.

| Bonus category | Implementation | Source code |
|---|---|---|
| GitHub | Public repository with commit history | [Repository](https://github.com/sefazeybek/mis233-final-project) |
| Datasource add | Custom Grafana data source plugin with its own configuration and query editors | [Plugin](sefazybk-uptimesentineldatasource-datasource/src/plugin.json) · [Configuration](sefazybk-uptimesentineldatasource-datasource/src/components/ConfigEditor.tsx) |
| Datasource ops | REST API integration, target filtering, optional ground-truth labels, data frame conversion and error handling | [Data source](sefazybk-uptimesentineldatasource-datasource/src/datasource.ts) · [Query editor](sefazybk-uptimesentineldatasource-datasource/src/components/QueryEditor.tsx) |
| Panel ops | Real measurements, summary statistics, configurable alert rules, interactive SVG chart, incident highlighting, grouped alarm markers and rule comparison | [Panel](sefazybk-uptimesentinel-panel/src/components/SimplePanel.tsx) · [Chart](sefazybk-uptimesentinel-panel/src/components/ResponseTimeChart.tsx) · [Scoreboard](sefazybk-uptimesentinel-panel/src/components/Scoreboard.tsx) · [Options](sefazybk-uptimesentinel-panel/src/module.ts) |
| WebSocket | Live measurement streaming, automatic reconnection, REST history recovery and duplicate removal | [Server](sentinel-server/stream.mjs) · [Client](sefazybk-uptimesentineldatasource-datasource/src/liveStream.ts) · [Merging](sefazybk-uptimesentineldatasource-datasource/src/mergeMeasurements.ts) · [Browser test](sefazybk-uptimesentinel-panel/tests/websocket.spec.ts) |
| Test | 28 unit tests and 10 project-specific browser tests | [Panel unit tests](sefazybk-uptimesentinel-panel/src/rules.test.ts) · [Data source unit tests](sefazybk-uptimesentineldatasource-datasource/src/datasource.test.ts) · [Panel E2E](sefazybk-uptimesentinel-panel/tests/) · [Data source E2E](sefazybk-uptimesentineldatasource-datasource/tests/) |
| Good code | TypeScript, separation of calculation logic from UI components, reusable functions, automated testing and linting | [Measurements](sefazybk-uptimesentinel-panel/src/measurements.ts) · [Incidents](sefazybk-uptimesentinel-panel/src/incidents.ts) · [Alert rules](sefazybk-uptimesentinel-panel/src/rules.ts) |
| Documentation | Installation instructions, architecture diagram, API documentation, experimental methodology, results and troubleshooting | [README](README.md) |

The panel retrieves its measurements through a provisioned Grafana data source. Since I developed this data source specifically for the project, I leave the applicability of the separate Datasource usage bonus to the instructor.

## 10. Limitations

- Reset the API between scenarios and wait for at least one normal measurement (allow four seconds and verify recovery). Consecutive incidents without recovery can share a single alarm, leaving the second incident marked as missed.
- Unlabelled failures can trigger alarms but cannot establish a ground-truth incident.
- The monitored API runs locally, and the slowdowns are introduced under controlled conditions.
- Each scenario illustrates one controlled run. More trials with different delay patterns would be needed to draw general conclusions.
- Measurements are collected every two seconds, which limits the precision of incident detection.
- Measurements are stored in a local JSON Lines file. Long-term storage and retention management are outside the current scope.
- Live streaming requires a browser-accessible WebSocket endpoint. The alert rules run inside the panel and do not send Grafana Alerting notifications.
- The development environment uses locally built unsigned Grafana plugins.
- The panel currently evaluates the first data frame when multiple queries are present.

## 11. Troubleshooting

### Grafana cannot reach the measurement API

Check that `sentinel.mjs` is running and that the following endpoint responds successfully.

```bash
curl http://localhost:3200/api/health
```

A healthy service returns the following JSON.

```json
{"status":"ok"}
```

The Grafana data source should use `http://host.docker.internal:3200` because Grafana runs inside Docker.

### The dashboard shows no measurements

- Check that both Node.js services are running.
- Confirm that the target is set to `demo-api`.
- Check the selected Grafana time range.
- Wait for a few measurement intervals and refresh the dashboard.

### Plugins are missing in Grafana

Build both plugins before starting Grafana.

Check that the data source plugin's `dist` directory is mounted through the panel project's `docker-compose.yaml` file.

### Chromium cannot start during browser tests

Install the required system libraries from the plugin directory.

```bash
npx playwright install-deps chromium
```

### Live measurements and clock differences

The measurement server and browser may use slightly different clocks.
I added a five-minute tolerance for measurements timestamped ahead
of the browser during live streaming and history recovery.

The panel adjusts the right edge of its time window when a newer
measurement is received. Fixed historical queries retain their
original time boundaries.

If live measurements stop appearing, compare the Windows and WSL
clocks and restart WSL if necessary.

### Windows and WSL setup

On Windows, make sure hardware virtualization is enabled, Docker Desktop is running and WSL integration is enabled for Ubuntu. Node.js and npm should also be installed inside the WSL environment.

During development, I encountered a WSL 2 virtualization issue even though virtualization was enabled in Task Manager. I resolved it by enabling the required Windows features, checking the hypervisor configuration and restarting the computer.

I also encountered the `0x80370114` error while starting Ubuntu. After repairing the Windows system components and restarting the computer, I was able to run Docker and Grafana successfully.

These troubleshooting steps were specific to my development environment.

## 12. Repository Structure

### Submission contents

| Item | Location |
|---|---|
| Panel and data source | [Panel](sefazybk-uptimesentinel-panel/) · [Data source](sefazybk-uptimesentineldatasource-datasource/) |
| Demo API and collector | [Server](sentinel-server/) |
| Provisioned Grafana dashboard | [dashboard.json](sefazybk-uptimesentinel-panel/provisioning/dashboards/dashboard.json) |
| Dashboard with developer name | [Dashboard](docs/screenshots/dashboard.png) |
| Experiment screenshots | [All screenshots](docs/screenshots/) |
| Setup, experiments and test results | [Project README](README.md) |
| Demo video | See the demo video entry at the top of this README. |

### File tree

```text
mis233-final-project/
├── README.md
├── docs/screenshots/
│   ├── dashboard.png
│   ├── panel-options.png
│   ├── interaction.png
│   ├── datasource.png
│   ├── query-editor.png
│   ├── datasource-error.png
│   ├── outage.png
│   ├── websocket-live.png
│   ├── websocket-reconnecting.png
│   └── websocket-recovered.png
├── sefazybk-uptimesentinel-panel/
│   ├── src/
│   │   ├── components/
│   │   │   ├── SimplePanel.tsx
│   │   │   ├── ResponseTimeChart.tsx
│   │   │   └── Scoreboard.tsx
│   │   ├── measurements.ts
│   │   ├── incidents.ts
│   │   ├── rules.ts
│   │   └── rules.test.ts
│   ├── provisioning/
│   ├── tests/
│   ├── docker-compose.yaml
│   └── package-lock.json
├── sefazybk-uptimesentineldatasource-datasource/
│   ├── src/
│   │   ├── components/
│   │   │   ├── ConfigEditor.tsx
│   │   │   └── QueryEditor.tsx
│   │   ├── liveStream.ts
│   │   ├── liveStream.test.ts
│   │   ├── mergeMeasurements.ts
│   │   ├── mergeMeasurements.test.ts
│   │   ├── datasource.ts
│   │   ├── datasource.test.ts
│   │   └── types.ts
│   ├── provisioning/
│   ├── tests/
│   └── package-lock.json
└── sentinel-server/
    ├── package.json
    ├── package-lock.json
    ├── stream.mjs
    ├── demo-api.mjs
    ├── sentinel.mjs
    ├── api.mjs
    └── read-measurements.mjs
```

## Author

**Sefa İsmail Zeybek** · Management Information Systems, Boğaziçi University

MIS 233.01 Advanced Web Development · Fall 2026
