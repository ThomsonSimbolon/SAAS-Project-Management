import 'dotenv/config';
import { connectDB } from '../src/config/db.js';
import app from '../src/app.js';

const PORT = process.env.PORT || 5000;

async function start() {
  console.log('[dev] Connecting to MySQL database...');
  await connectDB();

  const server = app.listen(PORT, () => {
    console.log(`[dev] API listening on http://localhost:${PORT}`);
    console.log('[dev] Try: curl http://localhost:' + PORT + '/api/health');
  });

  async function shutdown() {
    console.log('\n[dev] Shutting down...');
    server.close();
    process.exit(0);
  }

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

start().catch((err) => {
  console.error('[dev] Failed to start:', err);
  process.exit(1);
});
