// upload.js
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { isConfigured, hasAnyConfig, assertConfigured, putObject, deleteObject } = require('../utils/r2Storage');

const UPLOAD_DIR = path.resolve(process.env.UPLOAD_DIR || process.env.RAILWAY_VOLUME_MOUNT_PATH || path.join(__dirname, '..', 'uploads'));

// Ensure the uploads directory exists before multer tries to write into it —
// a fresh clone of this repo won't have it checked in (it's typically
// gitignored), so create it on boot rather than letting the first upload fail.
if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

const storage = multer.memoryStorage();
const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];
const HERO_MEDIA_MIME_TYPES = [...ALLOWED_MIME_TYPES, 'image/gif', 'video/mp4', 'video/webm'];

const makeFilename = (file) => {
  const uniqueSuffix = `${Date.now()}-${Math.round(Math.random() * 1e9)}`;
  const extension = path.extname(file.originalname).toLowerCase().replace(/[^.a-z0-9]/g, '');
  return `${uniqueSuffix}${extension}`;
};

const upload = multer({
  storage,
  filename: (req, file, cb) => {
    cb(null, makeFilename(file));
  },
  fileFilter: (req, file, cb) => {
    if (ALLOWED_MIME_TYPES.includes(file.mimetype)) cb(null, true);
    else cb(new Error('Only JPEG, PNG, WEBP, and AVIF image files are allowed.'));
  },
  limits: { fileSize: 5 * 1024 * 1024 },
});

// Kept for the cinematic hero media editor, which also accepts GIF and video.
// It uses the same R2 persistence middleware as ordinary image uploads.
const heroMediaUpload = multer({
  storage,
  fileFilter: (req, file, cb) => {
    if (HERO_MEDIA_MIME_TYPES.includes(file.mimetype)) return cb(null, true);
    return cb(new Error('Choose a JPEG, PNG, WEBP, AVIF, GIF, MP4, or WEBM file.'));
  },
  limits: { fileSize: 50 * 1024 * 1024 },
});

function persistUploads(req, res, next) {
  const files = req.files ? [...req.files] : req.file ? [req.file] : [];
  if (!files.length) return next();

  (async () => {
    const saved = [];
    try {
      for (const file of files) {
        file.filename = makeFilename(file);
        if (isConfigured()) {
          await putObject(file.filename, file.buffer, file.mimetype);
          file.storage = 'r2';
        } else {
          if (hasAnyConfig() || process.env.NODE_ENV === 'production') assertConfigured();
          file.path = path.join(UPLOAD_DIR, file.filename);
          await fs.promises.writeFile(file.path, file.buffer, { flag: 'wx' });
          file.storage = 'local';
        }
        file.publicPath = `/uploads/${file.filename}`;
        saved.push(file);
      }
      next();
    } catch (error) {
      await Promise.allSettled(saved.map((file) => file.storage === 'r2'
        ? deleteObject(file.filename)
        : fs.promises.unlink(file.path)));
      next(error);
    }
  })();
}

module.exports = upload;
module.exports.UPLOAD_DIR = UPLOAD_DIR;
module.exports.persist = persistUploads;
module.exports.heroMedia = heroMediaUpload;
module.exports.persistHeroMedia = persistUploads;
