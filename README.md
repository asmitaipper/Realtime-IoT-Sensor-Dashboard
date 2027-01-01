# Realtime IoT Sensor Dashboard

Full-stack learning demo with a Node.js WebSocket server and a React dashboard that streams simulated temperature, humidity, and vibration readings.

## Run locally

Start the server by running npm install inside server/ and then npm start. It listens on port 4000.

Start the dashboard by running npm install inside client/ and then npm run dev. Open the Vite URL shown in the terminal.

The client connects to ws://localhost:4000 and keeps the most recent 60 readings in the browser.

## Project structure

- server/ contains the Express and WebSocket stream.
- client/ contains the Vite, React, and Recharts dashboard.

## Project status

The repository now includes the missing Vite entry files and package manifest. Sensor data is simulated for demonstration and is not connected to physical devices.
