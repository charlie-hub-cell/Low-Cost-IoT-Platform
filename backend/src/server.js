const http = require('http');
const express = require('express');
const helmet = require('helmet');
const cors = require('cors');
const morgan = require('morgan');

const config = require('./config');
const { runBootstrap } = require('./bootstrap');
const { attachWebSocket } = require('./websocket/ws');
const { connectMqtt } = require('./mqtt/mqttClient');

const authRoutes = require('./routes/auth');
const userRoutes = require('./routes/users');
const deviceRoutes = require('./routes/devices');
const sensorRoutes = require('./routes/sensors');
const alertRoutes = require('./routes/alerts');
const commandRoutes = require('./routes/commands');

const app = express();

app.use(helmet());
app.use(cors({ origin: config.corsOrigin }));
app.use(express.json({ limit: '2mb' }));
app.use(morgan(config.env === 'production' ? 'combined' : 'dev'));

app.get('/health', (req, res) => res.json({ status: 'ok', time: new Date().toISOString() }));

app.use('/auth', authRoutes);
app.use('/users', userRoutes);
app.use('/devices', deviceRoutes);
app.use('/sensors', sensorRoutes);
app.use('/alerts', alertRoutes);
app.use('/commands', commandRoutes);

// Central error handler
app.use((err, req, res, next) => {
  console.error('[error]', err);
  res.status(err.status || 500).json({ error: err.message || 'Internal server error' });
});

const server = http.createServer(app);
const { broadcast } = attachWebSocket(server);

async function start() {
  await runBootstrap();
  connectMqtt(broadcast);
  server.listen(config.port, () => {
    console.log(`[server] listening on port ${config.port} (${config.env})`);
  });
}

start().catch((err) => {
  console.error('[server] fatal startup error', err);
  process.exit(1);
});
