// server.js
require('dotenv').config();

const dns = require("dns");

dns.setServers([
  "1.1.1.1",
  "8.8.8.8"
]);

const connectDB = require("./config/db");
const app = require('./app');
const { isConfigured } = require('./utils/r2Storage');
const migrateUploadsToR2 = require('./utils/migrateUploadsToR2');

const PORT = process.env.PORT || 5000;

async function startServer() {
  // Preserve existing /uploads URLs by copying volume files before serving
  // redirects to R2 on the first R2-enabled boot.
  if (isConfigured()) {
    const result = await migrateUploadsToR2();
    if (result.skipped) console.log('[R2 migration] Previously completed for this volume.');
    else console.log(`[R2 migration] Complete (${result.copied} file(s)).`);
  }

  await connectDB();
  app.listen(PORT, () => {
    console.log(`[Server] perfume API running on port ${PORT}`);
  });
}

startServer().catch((error) => {
  console.error(`[Server] Startup failed: ${error.message}`);
  process.exit(1);
});
