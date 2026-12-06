import { createApp } from './app.js';
import { loadConfig, settings } from './config.js';
import { createLedger, type Ledger } from './gateway.js';

let ledger: Ledger | undefined;
try {
  const config = settings();
  ledger = createLedger(await loadConfig(config.configPath), config.timeoutMs);
  const server = createApp(ledger).listen(config.port, config.host, () => {
    console.log(`ReBuild API ready at http://${config.host}:${config.port}; use /api/lots to check Fabric connectivity.`);
  });
  server.on('error', () => { ledger?.close(); console.error('API could not bind its configured address.'); process.exitCode = 1; });
  let stopping = false;
  const shutdown = () => {
    if (stopping) return;
    stopping = true;
    server.close(() => { ledger?.close(); });
    setTimeout(() => { ledger?.close(); process.exit(1); }, 10000).unref();
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
} catch {
  ledger?.close();
  // Do not print crypto/parser exceptions that may include private material.
  console.error('API startup failed. Check FABRIC_CONNECTION_CONFIG, fixed user/MSP mappings, readable valid certificates, matching EC keys, and HOST/PORT/FABRIC_TIMEOUT_MS.');
  process.exitCode = 1;
}
