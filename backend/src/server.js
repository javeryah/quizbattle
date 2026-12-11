const http = require('http');
const { Server } = require('socket.io');
const { createAdapter } = require('@socket.io/redis-adapter');
const config = require('./config');
const db = require('./db');
const store = require('./store');
const { createApp } = require('./app');
const { registerSocketHandlers } = require('./socket');

async function main() {
  await store.connect();
  await db.init();

  const app = createApp({ db, store, corsOrigin: config.corsOrigin, podName: config.podName });
  const server = http.createServer(app);

  const io = new Server(server, { cors: { origin: config.corsOrigin } });
  // Redis adapter: an event emitted on one pod reaches sockets connected to every other pod.
  const pub = store.client.duplicate();
  const sub = store.client.duplicate();
  await Promise.all([pub.connect(), sub.connect()]);
  io.adapter(createAdapter(pub, sub));

  registerSocketHandlers(io, { db, store });

  server.listen(config.port, () => {
    console.log(`[quizbattle] backend listening on :${config.port} (pod ${config.podName})`);
  });

  const shutdown = (signal) => {
    console.log(`[quizbattle] ${signal} received, shutting down…`);
    io.close();
    server.close(async () => {
      await Promise.allSettled([db.pool.end(), store.client.quit(), pub.quit(), sub.quit()]);
      process.exit(0);
    });
    setTimeout(() => process.exit(0), 10000).unref();
  };
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

main().catch((err) => {
  console.error('[quizbattle] failed to start', err);
  process.exit(1);
});
