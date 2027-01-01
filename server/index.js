import express from "express";
import cors from "cors";
import { WebSocketServer } from "ws";

const app = express();
const PORT = Number(process.env.PORT || 4000);

app.use(cors());
app.use(express.json());

const DEVICES = [
  { id: "NODE-01", name: "Server Rack Alpha", zone: "Zone A", baseTemp: 24.5, baseHum: 46, baseVib: 0.025, basePm: 18 },
  { id: "NODE-02", name: "Cold Storage Bay",  zone: "Zone B", baseTemp: 6.2,  baseHum: 64, baseVib: 0.018, basePm: 11 },
  { id: "NODE-03", name: "CNC Spindle Rig",   zone: "Floor 2", baseTemp: 31.0, baseHum: 42, baseVib: 0.058, basePm: 38 },
  { id: "NODE-04", name: "Greenhouse Hub",    zone: "Roof",    baseTemp: 26.8, baseHum: 71, baseVib: 0.012, basePm: 14 }
];

let injectedFault = null; // { type: 'heat'|'vibration'|'humidity', nodeId, ttl }
const latestReadings = new Map();

function round(val, digits = 2) {
  const f = 10 ** digits;
  return Math.round(val * f) / f;
}

function generateReading(device) {
  let temperature = device.baseTemp + (Math.random() - 0.5) * 4.2;
  let humidity = device.baseHum + (Math.random() - 0.5) * 10;
  let vibration = Math.max(0.002, device.baseVib + (Math.random() - 0.5) * 0.032);
  let pm25 = Math.max(4, device.basePm + (Math.random() - 0.5) * 12);

  if (injectedFault && injectedFault.nodeId === device.id && injectedFault.ttl > 0) {
    if (injectedFault.type === "heat") temperature += 12.5;
    if (injectedFault.type === "vibration") vibration += 0.095;
    if (injectedFault.type === "humidity") humidity = Math.max(15, humidity - 28);
    injectedFault.ttl -= 1;
    if (injectedFault.ttl <= 0) injectedFault = null;
  }

  const reasons = [];
  if (temperature > (device.id === "NODE-02" ? 12 : 34)) reasons.push("HIGH_TEMP");
  if (humidity < 32) reasons.push("LOW_HUMIDITY");
  if (vibration > 0.085) reasons.push("EXCESS_VIBRATION");
  if (pm25 > 50) reasons.push("HIGH_PM25");

  const payload = {
    nodeId: device.id,
    deviceName: device.name,
    zone: device.zone,
    timestamp: Date.now(),
    temperature: round(temperature, 1),
    humidity: round(Math.min(98, Math.max(10, humidity)), 1),
    vibration: round(vibration, 3),
    pm25: round(pm25, 0),
    anomaly: reasons.length > 0,
    reasons
  };
  latestReadings.set(device.id, payload);
  return payload;
}

app.get("/", (_req, res) => {
  res.json({
    service: "PulseGrid IoT Telemetry Server",
    version: "2.0.0",
    ws: `ws://localhost:${PORT}`,
    endpoints: ["/health", "/api/devices", "/api/inject"]
  });
});

app.get("/health", (_req, res) => {
  res.json({ status: "ok", devices: DEVICES.length, uptimeSec: Math.round(process.uptime()) });
});

app.get("/api/devices", (_req, res) => {
  res.json({
    devices: DEVICES.map((d) => ({ ...d, latest: latestReadings.get(d.id) || null }))
  });
});

app.post("/api/inject", (req, res) => {
  const { nodeId = "NODE-01", type = "heat" } = req.body || {};
  if (!["heat", "vibration", "humidity"].includes(type)) {
    return res.status(400).json({ error: "Invalid fault type" });
  }
  injectedFault = { nodeId, type, ttl: 3 };
  return res.json({ scheduled: injectedFault });
});

const server = app.listen(PORT, () => {
  console.log(`PulseGrid HTTP + WS server running on http://localhost:${PORT}`);
});

const wss = new WebSocketServer({ server });

wss.on("connection", (ws) => {
  ws.send(JSON.stringify({ type: "fleet", devices: DEVICES }));

  const interval = setInterval(() => {
    if (ws.readyState !== 1) return;
    const batch = DEVICES.map(generateReading);
    ws.send(JSON.stringify({ type: "readings", timestamp: Date.now(), batch }));
  }, 1000);

  ws.on("message", (raw) => {
    try {
      const msg = JSON.parse(String(raw));
      if (msg.type === "inject" && msg.fault && msg.nodeId) {
        injectedFault = { nodeId: msg.nodeId, type: msg.fault, ttl: 3 };
      }
    } catch {
      // ignore malformed messages
    }
  });

  ws.on("close", () => clearInterval(interval));
});

process.on("SIGINT", () => {
  wss.close();
  server.close(() => process.exit(0));
});
