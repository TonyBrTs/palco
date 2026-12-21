import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildServer } from './app.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const defaultDbPath = path.resolve(__dirname, '../data/palco.sqlite');

const rawPort = Number(process.env.PORT ?? 3001);
if (!Number.isInteger(rawPort) || rawPort <= 0 || rawPort > 65535) {
  throw new Error(`Puerto inválido: ${process.env.PORT}`);
}
const port = rawPort;
const host = process.env.HOST ?? '127.0.0.1';
const dbPath = process.env.PALCO_DB_PATH ?? defaultDbPath;

const built = await buildServer({
  dbPath,
  logger: true,
});

const shutdown = async () => {
  await built.closeAll();
  process.exit(0);
};

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

const address = await built.app.listen({ port, host });
console.log(`Palco API lista en ${address} (SQLite: ${dbPath})`);
