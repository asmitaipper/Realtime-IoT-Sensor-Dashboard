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
  const [data, setData] = useState([]);
  const [lastReading, setLastReading] = useState(null);
  const [connection, setConnection] = useState("connecting");

  useEffect(() => {
    let ws;
    let reconnectTimer;
    let disposed = false;

    const connect = () => {
      ws = new WebSocket(WS_URL);
      setConnection("connecting");

      ws.onopen = () => setConnection("live");

      ws.onmessage = (event) => {
        try {
          const msg = JSON.parse(event.data);
          setLastReading(msg);
          setData((prev) => [...prev, {
            ...msg,
            timeLabel: new Date(msg.timestamp).toLocaleTimeString()
          }].slice(-60));
        } catch {
          setConnection("error");
        }
      };

      ws.onerror = () => setConnection("error");
      ws.onclose = () => {
        if (!disposed) {
          setConnection("reconnecting");
          reconnectTimer = window.setTimeout(connect, 2000);
        }
      };
    };

    connect();

    return () => {
      disposed = true;
      window.clearTimeout(reconnectTimer);
      ws?.close();
    };
  }, []);

  const anomalyCount = data.filter(d => d.anomaly).length;
  const averageTemperature = useMemo(() => {
    if (!data.length) return "--";
    return `${(data.reduce((sum, reading) => sum + reading.temperature, 0) / data.length).toFixed(1)} °C`;
  }, [data]);

  return (
    <div className="app">
      <header className="header">
        <div>
          <p className="eyebrow">Operations monitor · live demo</p>
          <h1>Realtime IoT Sensor Dashboard</h1>
          <p>Node.js backend + React dashboard streaming simulated sensor data.</p>
        </div>
        <span className={`connection connection-${connection}`} role="status">● {connection}</span>
      </header>

      <section className="cards">
        <div className="card">
          <h3>Latest Temperature</h3>
          <p>{lastReading ? `${lastReading.temperature} °C` : "--"}</p>
        </div>
        <div className="card">
          <h3>Latest Humidity</h3>
          <p>{lastReading ? `${lastReading.humidity} %` : "--"}</p>
        </div>
        <div className="card">
          <h3>Latest Vibration</h3>
          <p>{lastReading ? lastReading.vibration : "--"}</p>
        </div>
        <div className={`card ${lastReading?.anomaly ? "card-alert" : ""}`}>
          <h3>Status</h3>
          <p>{lastReading ? (lastReading.anomaly ? "ANOMALY" : "Normal") : "--"}</p>
        </div>
        <div className="card">
          <h3>Anomalies (last 60s)</h3>
          <p>{anomalyCount}</p>
        </div>
        <div className="card">
          <h3>Average temperature</h3>
          <p>{averageTemperature}</p>
        </div>
      </section>

      <section className="chart-section">
        <h2>Sensor readings <span className="section-note">Last 60 samples · thresholds are demo rules</span></h2>
        <ResponsiveContainer width="100%" height={300}>
          <LineChart data={data}>
            <CartesianGrid strokeDasharray="3 3" />
            <XAxis dataKey="timeLabel" />
            <YAxis />
            <Tooltip />
            <Legend />
            <Line
              type="monotone"
              dataKey="temperature"
              stroke="#ff7300"
              dot={false}
            />
            <Line
              type="monotone"
              dataKey="humidity"
              stroke="#387908"
              dot={false}
            />
            <Line
              type="monotone"
              dataKey="vibration"
              stroke="#007bff"
              dot={false}
            />
          </LineChart>
        </ResponsiveContainer>
      </section>
    </div>
  );
}

export default App;
