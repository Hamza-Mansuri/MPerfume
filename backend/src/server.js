// MPerfume Backend Server
import dotenv from 'dotenv';
import { fileURLToPath } from 'url';
import path from 'path';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.join(__dirname, '../.env') });

import app from './app.js';
import { connectDB } from './config/db.js';

const port = Number(process.env.PORT || 5001);

process.on('uncaughtException', (err) => {
  console.error('[UNCAUGHT EXCEPTION]:', err);
});

process.on('unhandledRejection', (reason, promise) => {
  console.error('[UNHANDLED REJECTION]:', reason);
});

connectDB().finally(() => {
  const server = app.listen(port, () => {
    console.log(`MP API running on http://localhost:${port}`);
  });
  server.on('error', (err) => {
    console.error(`Server error on port ${port}:`, err);
  });
});
