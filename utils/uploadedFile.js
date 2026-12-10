const fs = require('fs');
const path = require('path');
const { UPLOAD_DIR } = require('../middlewares/upload');
const { isConfigured, deleteObject, keyFromUploadUrl } = require('./r2Storage');

async function removeUploadedFile(fileOrUrl) {
  const url = typeof fileOrUrl === 'string' ? fileOrUrl : null;
  const filename = typeof fileOrUrl === 'object' && fileOrUrl ? fileOrUrl.filename : null;
  const key = filename || keyFromUploadUrl(url);
  if (!key || key.includes('..') || key.includes('/') || key.includes('\\')) return;

  if (isConfigured()) {
    try { await deleteObject(key); } catch (error) { console.error('Could not delete uploaded R2 object:', error.message); }
    return;
  }

  const target = path.resolve(UPLOAD_DIR, key);
  if (!target.startsWith(`${path.resolve(UPLOAD_DIR)}${path.sep}`)) return;
  try { await fs.promises.unlink(target); } catch (error) { if (error.code !== 'ENOENT') console.error('Could not delete uploaded file:', error.message); }
}

module.exports = removeUploadedFile;
