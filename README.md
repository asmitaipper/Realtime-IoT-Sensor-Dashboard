# PulseGrid — Realtime IoT Sensor Telemetry Console

A multi-node **industrial-lab IoT telemetry console** designed in a distinct **Soft Mint-Ice & Architectural Seafoam** blueprint interface (`Space Grotesk` + `IBM Plex Mono`), backed by an upgraded **Node.js WebSocket v2.0 server** and **React + Recharts client**.

[![Live Console](https://img.shields.io/badge/Live%20Console-GitHub%20Pages-2f7d73?style=flat-square&logo=github)](https://asmitaipper.github.io/Realtime-IoT-Sensor-Dashboard/)
[![Node.js + WS](https://img.shields.io/badge/Server-Node.js%20%2B%20WebSocket-4b6ab3?style=flat-square&logo=node.js)](server/index.js)
[![License: MIT](https://img.shields.io/badge/License-MIT-825aa3?style=flat-square)](LICENSE)

---

## Live Demo

**[Open PulseGrid Live Telemetry Console →](https://asmitaipper.github.io/Realtime-IoT-Sensor-Dashboard/)**

> The live GitHub Pages console starts in **built-in simulator mode** so it streams immediately without a local server — and includes a **`Try WS :4000`** button to auto-connect directly to your local Node.js WebSocket backend!

---

## Key Features

### Hardware-Inspired Telemetry Console (`docs/`)
- **Blueprint Dot-Grid Layout** — Full-height left hardware control rail + compact instrument status strip + bento telemetry canvas (distinct from standard card dashboards).
- **4-Node Device Fleet** — Monitor and switch between `NODE-01` (Server Rack Alpha), `NODE-02` (Cold Storage Bay), `NODE-03` (CNC Spindle Rig), and `NODE-04` (Greenhouse Hub).
- **Radial Arc Gauges** — Live 270° SVG gauges for **Temperature (°C)**, **Humidity (%)**, **Vibration (g)**, and **Air Quality (PM2.5)** that turn crimson on threshold breach.
- **Multi-Channel Live Oscilloscope** — Toggleable waveforms with dashed threshold reference lines and anomaly spike markers over the last 60 samples.
- **Fault Injection Engine** — Trigger `Heat Spike`, `Vibration Burst`, or `Humidity Drop` faults on demand (works in simulator **and** over real WebSocket!) to test anomaly detection live.
- **Editable Thresholds & Sample Rate** — Tune `0.5s / 1s / 2s / 5s` polling speed and live alert sliders directly from the control rail.
- **Fleet Matrix, Incident Log & CSV Export** — Watch fleet-wide status, clear incident logs, and download sensor history as CSV.

### Full-Stack Backend & React Client
- **Node.js WebSocket Server v2.0 (`server/index.js`)** — Streams 4-node telemetry batches every second, exposes `GET /health`, `GET /api/devices`, and `POST /api/inject`, supports WebSocket `inject` commands, and shuts down cleanly.
- **React + Vite + Recharts Client (`client/`)** — Updated for the multi-device v2 WebSocket protocol with matching Mint-Ice styling.

---

## Project Structure

```text
Realtime-IoT-Sensor-Dashboard/
├── docs/                  # Live GitHub Pages telemetry console (zero deps)
│   ├── index.html
│   ├── favicon.svg
│   ├── styles.css
│   └── app.js
├── server/                # Express + WebSocket v2.0 multi-node stream server
│   ├── index.js
│   └── package.json
├── client/                # React + Vite + Recharts dashboard client
│   └── src/
│       ├── App.jsx
│       ├── index.css
│       └── main.jsx
├── LICENSE                # MIT License
└── README.md
```

---

## Run Locally (Full-Stack)

```bash
# 1. Start the WebSocket backend on port 4000
cd server
npm install
npm start

# 2. In a second terminal, start the React client
cd client
npm install
npm run dev
```

Or open the live console on GitHub Pages and click **`Try WS :4000`** to stream directly from your local backend!

---

## License

Released under the [MIT License](LICENSE) © [Asmita Ipper](https://github.com/asmitaipper).
