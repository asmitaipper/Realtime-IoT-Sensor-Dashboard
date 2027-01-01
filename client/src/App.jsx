import React, { useEffect, useMemo, useState } from "react";
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
  ResponsiveContainer
} from "recharts";

const WS_URL = import.meta.env.VITE_WS_URL || "ws://localhost:4000";

function App() {
  const [devices, setDevices] = useState([]);
  const [selectedNode, setSelectedNode] = useState("NODE-01");
  const [history, setHistory] = useState({});
  const [latest, setLatest] = useState({});
  const [connection, setConnection] = useState("connecting");
  const [alerts, setAlerts] = useState([]);

  useEffect(() => {
    let ws;
    let timer;
    let disposed = false;

    const connect = () => {
      ws = new WebSocket(WS_URL);
      setConnection("connecting");
      ws.onopen = () => setConnection("live");
      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          if (msg.type === "fleet") {
            setDevices(msg.devices);
            return;
          }
          if (msg.type === "readings" && Array.isArray(msg.batch)) {
            const label = new Date(msg.timestamp).toLocaleTimeString();
            setLatest((prev) => {
              const next = { ...prev };
              msg.batch.forEach((r) => { next[r.nodeId] = r; });
              return next;
            });
            setHistory((prev) => {
              const next = { ...prev };
              msg.batch.forEach((r) => {
                next[r.nodeId] = [...(next[r.nodeId] || []), { ...r, timeLabel: label }].slice(-60);
              });
              return next;
            });
            const newAlerts = msg.batch
              .filter((r) => r.anomaly)
              .map((r) => ({ id: `${r.nodeId}-${r.timestamp}`, nodeId: r.nodeId, time: label, reasons: r.reasons.join(" · ") }));
            if (newAlerts.length) {
              setAlerts((prev) => [...newAlerts, ...prev].slice(0, 20));
            }
          }
        } catch {
          setConnection("error");
        }
      };
      ws.onerror = () => setConnection("error");
      ws.onclose = () => {
        if (!disposed) {
          setConnection("reconnecting");
          timer = window.setTimeout(connect, 2000);
        }
      };
    };

    connect();
    return () => {
      disposed = true;
      window.clearTimeout(timer);
      ws?.close();
    };
  }, []);

  const series = history[selectedNode] || [];
  const current = latest[selectedNode] || null;
  const avgTemp = useMemo(() => {
    if (!series.length) return "--";
    return `${(series.reduce((s, r) => s + r.temperature, 0) / series.length).toFixed(1)}°C`;
  }, [series]);

  return (
    <div className="pg-shell">
      <header className="pg-header">
        <div>
          <p className="pg-eyebrow">PULSEGRID · MULTI-NODE WEBSOCKET CLIENT</p>
          <h1>{selectedNode} · {current?.deviceName || "Connecting"}</h1>
        </div>
        <div className="pg-controls">
          <select value={selectedNode} onChange={(e) => setSelectedNode(e.target.value)}>
            {(devices.length ? devices : [{ id: "NODE-01", name: "Server Rack Alpha" }]).map((d) => (
              <option key={d.id} value={d.id}>{d.id} — {d.name}</option>
            ))}
          </select>
          <span className={`pg-status ${connection}`}>{connection.toUpperCase()}</span>
        </div>
      </header>

      <section className="pg-kpis">
        <div className="pg-card"><span>TEMP</span><strong>{current ? `${current.temperature}°C` : "--"}</strong></div>
        <div className="pg-card"><span>HUMIDITY</span><strong>{current ? `${current.humidity}%` : "--"}</strong></div>
        <div className="pg-card"><span>VIBRATION</span><strong>{current ? `${current.vibration}g` : "--"}</strong></div>
        <div className="pg-card"><span>PM2.5</span><strong>{current ? current.pm25 : "--"}</strong></div>
        <div className="pg-card"><span>AVG TEMP</span><strong>{avgTemp}</strong></div>
        <div className={`pg-card ${current?.anomaly ? "alert" : ""}`}><span>STATE</span><strong>{current ? (current.anomaly ? "ALERT" : "OK") : "--"}</strong></div>
      </section>

      <section className="pg-panel">
        <h2>LIVE TELEMETRY WAVEFORM (60 SAMPLES)</h2>
        <ResponsiveContainer width="100%" height={300}>
          <LineChart data={series}>
            <CartesianGrid strokeDasharray="3 3" stroke="#d5e4e1" />
            <XAxis dataKey="timeLabel" />
            <YAxis />
            <Tooltip />
            <Legend />
            <Line type="monotone" dataKey="temperature" stroke="#cf6744" dot={false} strokeWidth={2} />
            <Line type="monotone" dataKey="humidity" stroke="#2f7d73" dot={false} strokeWidth={2} />
            <Line type="monotone" dataKey="pm25" stroke="#825aa3" dot={false} strokeWidth={2} />
          </LineChart>
        </ResponsiveContainer>
      </section>

      <section className="pg-panel">
        <h2>RECENT ANOMALIES ({alerts.length})</h2>
        {alerts.length === 0 ? <p className="pg-muted">All nodes nominal.</p> : (
          <ul className="pg-alerts">
            {alerts.map((a) => <li key={a.id}><strong>{a.nodeId}</strong> — {a.reasons} <span>{a.time}</span></li>)}
          </ul>
        )}
      </section>
    </div>
  );
}

export default App;
