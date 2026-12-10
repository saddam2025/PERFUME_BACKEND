const fs = require('fs');
const path = require('path');
const { UPLOAD_DIR } = require('../middlewares/upload');
const { assertConfigured, putObject } = require('./r2Storage');

const MARKER = path.join(UPLOAD_DIR, '.r2-migration-complete');
const MIME_TYPES = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.gif': 'image/gif',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
};

async function migrateUploadsToR2({ force = false } = {}) {
  assertConfigured();
  if (!force) {
    try {
      await fs.promises.access(MARKER);
      return { skipped: true, copied: 0 };
    } catch {}
  }

  const entries = await fs.promises.readdir(UPLOAD_DIR, { withFileTypes: true });
  const files = entries.filter((entry) => entry.isFile() && entry.name !== path.basename(MARKER));
  let copied = 0;

  for (const entry of files) {
    const filename = path.basename(entry.name);
    const contentType = MIME_TYPES[path.extname(filename).toLowerCase()];
    if (!contentType) {
      console.warn(`[R2 migration] Skipped unsupported file extension: ${filename}`);
      continue;
    }
    const body = await fs.promises.readFile(path.join(UPLOAD_DIR, filename));
    await putObject(filename, body, contentType);
    copied += 1;
    console.log(`[R2 migration] Copied ${filename}`);
  }

  await fs.promises.writeFile(MARKER, new Date().toISOString(), { flag: 'w' });
  return { skipped: false, copied };
}

module.exports = migrateUploadsToR2;
