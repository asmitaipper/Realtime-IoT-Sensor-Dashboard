(function () {
  const DEVICES = [
    { id: "NODE-01", name: "Server Rack Alpha", zone: "Zone A", baseTemp: 24.5, baseHum: 46, baseVib: 0.025, basePm: 18 },
    { id: "NODE-02", name: "Cold Storage Bay",  zone: "Zone B", baseTemp: 6.2,  baseHum: 64, baseVib: 0.018, basePm: 11 },
    { id: "NODE-03", name: "CNC Spindle Rig",   zone: "Floor 2", baseTemp: 31.0, baseHum: 42, baseVib: 0.058, basePm: 38 },
    { id: "NODE-04", name: "Greenhouse Hub",    zone: "Roof",    baseTemp: 26.8, baseHum: 71, baseVib: 0.012, basePm: 14 }
  ];

  const state = {
    activeNodeId: "NODE-01",
    paused: false,
    rateMs: 1000,
    source: "SIMULATOR", // SIMULATOR | WS LIVE
    ws: null,
    history: Object.fromEntries(DEVICES.map(d => [d.id, []])),
    latest: {},
    alerts: [],
    totalSamples: 0,
    faultQueue: null, // { nodeId, type, ttl }
    channels: { temperature: true, humidity: true, vibration: true, pm25: false },
    thresholds: { maxTemp: 34, minHum: 32, maxVib: 0.085, maxPm: 50 }
  };

  let timer = null;

  function toast(msg) {
    const el = document.createElement("div");
    el.className = "toast";
    el.textContent = msg;
    document.getElementById("toastRegion").appendChild(el);
    setTimeout(() => el.remove(), 2200);
  }

  function round(v, d = 1) {
    const f = 10 ** d;
    return Math.round(v * f) / f;
  }

  function evaluateReasons(reading) {
    const t = state.thresholds;
    const reasons = [];
    const maxTemp = reading.nodeId === "NODE-02" ? Math.min(t.maxTemp, 12) : t.maxTemp;
    if (reading.temperature > maxTemp) reasons.push(`TEMP ${reading.temperature}°C > ${maxTemp}°C`);
    if (reading.humidity < t.minHum) reasons.push(`HUM ${reading.humidity}% < ${t.minHum}%`);
    if (reading.vibration > t.maxVib) reasons.push(`VIB ${reading.vibration}g > ${t.maxVib}g`);
    if (reading.pm25 > t.maxPm) reasons.push(`PM2.5 ${reading.pm25} > ${t.maxPm}`);
    return reasons;
  }

  function generateReading(dev) {
    let temperature = dev.baseTemp + (Math.random() - 0.5) * 4.2;
    let humidity = dev.baseHum + (Math.random() - 0.5) * 10;
    let vibration = Math.max(0.002, dev.baseVib + (Math.random() - 0.5) * 0.03);
    let pm25 = Math.max(4, dev.basePm + (Math.random() - 0.5) * 11);

    if (state.faultQueue && state.faultQueue.nodeId === dev.id && state.faultQueue.ttl > 0) {
      if (state.faultQueue.type === "heat") temperature += 12.5;
      if (state.faultQueue.type === "vibration") vibration += 0.095;
      if (state.faultQueue.type === "humidity") humidity = Math.max(12, humidity - 30);
      state.faultQueue.ttl -= 1;
      if (state.faultQueue.ttl <= 0) state.faultQueue = null;
    }

    return {
      nodeId: dev.id,
      deviceName: dev.name,
      zone: dev.zone,
      timestamp: Date.now(),
      temperature: round(temperature, 1),
      humidity: round(Math.min(98, Math.max(10, humidity)), 1),
      vibration: round(vibration, 3),
      pm25: round(pm25, 0)
    };
  }

  function ingestBatch(batch) {
    batch.forEach(raw => {
      const reasons = evaluateReasons(raw);
      const reading = { ...raw, anomaly: reasons.length > 0, reasons };
      state.latest[raw.nodeId] = reading;
      const arr = state.history[raw.nodeId] || [];
      arr.push(reading);
      if (arr.length > 60) arr.shift();
      state.history[raw.nodeId] = arr;

      if (reasons.length > 0) {
        state.alerts.unshift({
          id: `${raw.nodeId}-${Date.now()}-${Math.random()}`,
          nodeId: raw.nodeId,
          msg: reasons.join(" · "),
          time: new Date(raw.timestamp).toLocaleTimeString()
        });
        state.alerts = state.alerts.slice(0, 30);
      }
    });
    state.totalSamples += 1;
    render();
  }

  function tick() {
    if (state.paused || state.source === "WS LIVE") return;
    ingestBatch(DEVICES.map(generateReading));
  }

  function restartTimer() {
    clearInterval(timer);
    timer = setInterval(tick, state.rateMs);
  }

  function tryWebSocket() {
    if (state.ws) {
      state.ws.close();
      state.ws = null;
      state.source = "SIMULATOR";
      toast("Switched back to built-in simulator");
      render();
      return;
    }
    try {
      const ws = new WebSocket("ws://localhost:4000");
      ws.onopen = () => {
        state.ws = ws;
        state.source = "WS LIVE";
        toast("Connected to ws://localhost:4000");
        render();
      };
      ws.onmessage = (e) => {
        const msg = JSON.parse(e.data);
        if (msg.type === "readings" && Array.isArray(msg.batch)) {
          ingestBatch(msg.batch);
        }
      };
      ws.onerror = () => {
        toast("Local WS server not detected — staying on simulator");
      };
      ws.onclose = () => {
        state.ws = null;
        state.source = "SIMULATOR";
        render();
      };
    } catch (_) {
      toast("WebSocket unavailable — using simulator");
    }
  }

  function renderGauge(label, value, unit, min, max, color, breach, note) {
    const pct = Math.max(0, Math.min(1, (value - min) / (max - min)));
    const r = 27;
    const circ = 2 * Math.PI * r;
    const dash = circ * 0.75; // 270 deg arc
    const fill = dash * pct;

    return `
      <div class="gauge-card ${breach ? "breach" : ""}">
        <svg class="gauge-svg" viewBox="0 0 68 68">
          <g transform="rotate(135 34 34)">
            <circle cx="34" cy="34" r="${r}" fill="none" stroke="#dbe7e5" stroke-width="6.5" stroke-dasharray="${dash} ${circ}" stroke-linecap="round"/>
            <circle cx="34" cy="34" r="${r}" fill="none" stroke="${breach ? "#c94856" : color}" stroke-width="6.5" stroke-dasharray="${fill} ${circ}" stroke-linecap="round"/>
          </g>
          <text x="34" y="38" text-anchor="middle" font-family="IBM Plex Mono, monospace" font-size="11" font-weight="700" fill="#162928">${Math.round(pct * 100)}%</text>
        </svg>
        <div class="gauge-meta">
          <small>${label}</small>
          <strong>${value}<span style="font-size:13px;font-weight:500"> ${unit}</span></strong>
          <span>${note}</span>
        </div>
      </div>
    `;
  }

  function renderScope(series) {
    const svg = document.getElementById("scopeSvg");
    const W = 920, H = 260, padL = 42, padR = 16, padT = 16, padB = 26;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;
    const maxY = 110;

    const sx = (i) => padL + (i / Math.max(1, 59)) * plotW;
    const sy = (v) => padT + plotH - (Math.max(0, Math.min(maxY, v)) / maxY) * plotH;

    let out = "";
    // Horizontal grid lines
    [0, 25, 50, 75, 100].forEach(yVal => {
      const y = sy(yVal);
      out += `<line x1="${padL}" y1="${y}" x2="${W - padR}" y2="${y}" stroke="#d9e7e4" stroke-width="1"/>`;
      out += `<text x="${padL - 8}" y="${y + 4}" text-anchor="end" font-family="IBM Plex Mono, monospace" font-size="10" fill="#6e8784">${yVal}</text>`;
    });

    if (series.length > 1) {
      const linePath = (getter, color) => {
        const d = series.map((pt, i) => `${i === 0 ? "M" : "L"}${sx(i).toFixed(1)},${sy(getter(pt)).toFixed(1)}`).join(" ");
        return `<path d="${d}" fill="none" stroke="${color}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round"/>`;
      };

      if (state.channels.temperature) {
        const thY = sy(state.activeNodeId === "NODE-02" ? Math.min(state.thresholds.maxTemp, 12) : state.thresholds.maxTemp);
        out += `<line x1="${padL}" y1="${thY}" x2="${W - padR}" y2="${thY}" stroke="#cf6744" stroke-dasharray="5 5" stroke-opacity="0.6"/>`;
        out += linePath(p => p.temperature, "#cf6744");
      }
      if (state.channels.humidity) {
        const thY = sy(state.thresholds.minHum);
        out += `<line x1="${padL}" y1="${thY}" x2="${W - padR}" y2="${thY}" stroke="#2f7d73" stroke-dasharray="5 5" stroke-opacity="0.6"/>`;
        out += linePath(p => p.humidity, "#2f7d73");
      }
      if (state.channels.vibration) {
        out += linePath(p => p.vibration * 1000, "#4b6ab3");
      }
      if (state.channels.pm25) {
        out += linePath(p => p.pm25, "#825aa3");
      }

      // Anomaly dots
      series.forEach((pt, i) => {
        if (!pt.anomaly) return;
        const y = state.channels.temperature ? sy(pt.temperature) : sy(pt.humidity);
        out += `<circle cx="${sx(i).toFixed(1)}" cy="${y.toFixed(1)}" r="4.5" fill="#c94856" stroke="#fff" stroke-width="1.5"/>`;
      });
    }

    out += `<text x="${padL}" y="${H - 6}" font-family="IBM Plex Mono, monospace" font-size="10" fill="#6e8784">-60 samples</text>`;
    out += `<text x="${W - padR}" y="${H - 6}" text-anchor="end" font-family="IBM Plex Mono, monospace" font-size="10" fill="#6e8784">LIVE</text>`;
    svg.innerHTML = out;
  }

  function exportCSV() {
    const arr = state.history[state.activeNodeId] || [];
    if (!arr.length) { toast("No samples yet"); return; }
    const rows = [
      "timestamp,nodeId,temperature_C,humidity_pct,vibration_g,pm25,anomaly,reasons",
      ...arr.map(r => `${new Date(r.timestamp).toISOString()},${r.nodeId},${r.temperature},${r.humidity},${r.vibration},${r.pm25},${r.anomaly},"${(r.reasons || []).join("|")}"`)
    ];
    const blob = new Blob([rows.join("\n")], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `pulsegrid-${state.activeNodeId.toLowerCase()}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast(`Exported ${arr.length} samples for ${state.activeNodeId}`);
  }

  function render() {
    const activeDev = DEVICES.find(d => d.id === state.activeNodeId) || DEVICES[0];
    const cur = state.latest[state.activeNodeId];
    const series = state.history[state.activeNodeId] || [];

    // Status strip & rail indicators
    document.getElementById("activeNodeTag").textContent = activeDev.id;
    document.getElementById("activeNodeTitle").textContent = activeDev.name;
    document.getElementById("activeNodeZone").textContent = activeDev.zone;
    document.getElementById("liveClock").textContent = new Date().toLocaleTimeString();
    document.getElementById("sampleCounter").textContent = `${state.totalSamples} ticks`;
    document.getElementById("streamSourceLabel").textContent = state.paused ? "PAUSED" : state.source;
    document.getElementById("connectWsBtn").textContent = state.ws ? "Disconnect" : "Try WS :4000";
    document.getElementById("pauseBtn").textContent = state.paused ? "▸ Resume" : "❚❚ Pause";

    const led = document.getElementById("streamLed");
    led.className = `led ${state.paused ? "paused" : (cur && cur.anomaly ? "alert" : "")}`;

    // Node list
    document.getElementById("nodeList").innerHTML = DEVICES.map(d => {
      const r = state.latest[d.id];
      return `
        <button type="button" class="node-item ${d.id === state.activeNodeId ? "active" : ""} ${r && r.anomaly ? "has-alert" : ""}" data-node="${d.id}">
          <div>
            <strong>${d.name}</strong>
            <small>${d.id} · ${d.zone}</small>
          </div>
          <span class="mono strong" style="font-size:12px">${r ? `${r.temperature}°` : "--"}</span>
        </button>`;
    }).join("");

    // Gauges
    if (cur) {
      const maxT = cur.nodeId === "NODE-02" ? Math.min(state.thresholds.maxTemp, 12) : state.thresholds.maxTemp;
      document.getElementById("gaugeRow").innerHTML = [
        renderGauge("TEMPERATURE", cur.temperature, "°C", 0, 50, "#cf6744", cur.temperature > maxT, `Limit: ${maxT}°C`),
        renderGauge("HUMIDITY", cur.humidity, "%", 0, 100, "#2f7d73", cur.humidity < state.thresholds.minHum, `Min: ${state.thresholds.minHum}%`),
        renderGauge("VIBRATION", cur.vibration, "g", 0, 0.16, "#4b6ab3", cur.vibration > state.thresholds.maxVib, `Limit: ${state.thresholds.maxVib}g`),
        renderGauge("AIR PM2.5", cur.pm25, "µg", 0, 100, "#825aa3", cur.pm25 > state.thresholds.maxPm, `Limit: ${state.thresholds.maxPm}`)
      ].join("");
    }

    // Oscilloscope
    renderScope(series);

    // Fleet table
    document.getElementById("fleetTbody").innerHTML = DEVICES.map(d => {
      const r = state.latest[d.id];
      return `
        <tr class="${d.id === state.activeNodeId ? "selected-row" : ""}" style="cursor:pointer" data-node="${d.id}">
          <td class="mono strong">${d.id}</td>
          <td>${d.zone}</td>
          <td class="mono">${r ? `${r.temperature}°C` : "--"}</td>
          <td class="mono">${r ? `${r.humidity}%` : "--"}</td>
          <td class="mono">${r ? `${r.vibration}g` : "--"}</td>
          <td class="mono">${r ? r.pm25 : "--"}</td>
          <td><span class="state-badge ${r && r.anomaly ? "err" : "ok"}">${r && r.anomaly ? "ALERT" : "OK"}</span></td>
        </tr>`;
    }).join("");

    // Alerts
    document.getElementById("alertSummary").textContent = `${state.alerts.length} recorded alert${state.alerts.length === 1 ? "" : "s"}`;
    document.getElementById("alertFeed").innerHTML = state.alerts.length
      ? state.alerts.map(a => `
          <div class="alert-item">
            <div><strong>${a.nodeId}</strong> · ${a.msg}</div>
            <small>${a.time}</small>
          </div>`).join("")
      : `<p class="sub" style="margin:0;padding:12px 0">All channels nominal. Use Fault Injection on the left rail to test alert rules.</p>`;
  }

  // Controls
  document.addEventListener("click", (e) => {
    const t = e.target;
    const nodeBtn = t.closest("[data-node]");
    if (nodeBtn) { state.activeNodeId = nodeBtn.dataset.node; render(); return; }

    const rateBtn = t.closest("[data-rate]");
    if (rateBtn) {
      state.rateMs = Number(rateBtn.dataset.rate);
      document.querySelectorAll(".rate-btn").forEach(b => b.classList.toggle("active", b === rateBtn));
      restartTimer();
      toast(`Sample rate set to ${state.rateMs / 1000}s`);
      return;
    }

    const inj = t.closest("[data-inject]");
    if (inj) {
      const fault = inj.dataset.inject;
      if (state.ws && state.ws.readyState === 1) {
        state.ws.send(JSON.stringify({ type: "inject", nodeId: state.activeNodeId, fault }));
      } else {
        state.faultQueue = { nodeId: state.activeNodeId, type: fault, ttl: 3 };
        if (!state.paused) tick();
      }
      toast(`Injected ${fault} fault on ${state.activeNodeId}`);
      return;
    }

    const ch = t.closest("[data-ch]");
    if (ch) {
      const k = ch.dataset.ch;
      state.channels[k] = !state.channels[k];
      ch.classList.toggle("active", state.channels[k]);
      renderScope(state.history[state.activeNodeId] || []);
    }
  });

  document.getElementById("pauseBtn").addEventListener("click", () => { state.paused = !state.paused; render(); });
  document.getElementById("stepBtn").addEventListener("click", () => {
    ingestBatch(DEVICES.map(generateReading));
  });
  document.getElementById("exportCsvBtn").addEventListener("click", exportCSV);
  document.getElementById("clearAlertsBtn").addEventListener("click", () => { state.alerts = []; render(); });
  document.getElementById("connectWsBtn").addEventListener("click", tryWebSocket);

  const wireThresh = (id, key, labelId, suffix) => {
    const el = document.getElementById(id);
    el.addEventListener("input", () => {
      state.thresholds[key] = Number(el.value);
      document.getElementById(labelId).textContent = `${el.value}${suffix}`;
      render();
    });
  };
  wireThresh("tTemp", "maxTemp", "tTempVal", "°C");
  wireThresh("tHum", "minHum", "tHumVal", "%");
  wireThresh("tVib", "maxVib", "tVibVal", "g");
  wireThresh("tPm", "maxPm", "tPmVal", "");

  // Seed 24 initial samples so the oscilloscope looks alive immediately on load!
  for (let i = 0; i < 24; i += 1) {
    const batch = DEVICES.map(generateReading);
    batch.forEach(raw => {
      const reasons = evaluateReasons(raw);
      const reading = { ...raw, anomaly: reasons.length > 0, reasons };
      state.latest[raw.nodeId] = reading;
      state.history[raw.nodeId].push(reading);
    });
    state.totalSamples += 1;
  }

  render();
  restartTimer();
})();
