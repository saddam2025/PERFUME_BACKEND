require('dotenv').config();

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const path = require('path');
const { rateLimit } = require('express-rate-limit');
const upload = require('./middlewares/upload');
const { isConfigured } = require('./utils/r2Storage');
const errorMiddleware = require('./middlewares/errorMiddleware');

const app = express();
app.set('trust proxy', 1);

const allowedOrigins = (process.env.CLIENT_URL || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);
for (const origin of ['https://perfume-frontend-lyart.vercel.app', 'http://localhost:5173', 'http://localhost:5174', 'http://localhost:5175']) {
  if (!allowedOrigins.includes(origin)) allowedOrigins.push(origin);
}

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({ origin: allowedOrigins, credentials: true }));

// Public browsing routes get a higher limit; everything else stays at 400
const publicPaths = [
  '/uploads',
  '/api/products',
  '/api/collections',
  '/api/gift-boxes',
  '/api/promotions',
  '/api/homepage-content',
];

const isPublicRead = (req) =>
  req.method === 'GET' &&
  publicPaths.some((p) => req.path === p || req.path.startsWith(`${p}/`));

const limiterOptions = {
  windowMs: 15 * 60 * 1000,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many requests. Please try again later.' },
};

app.use(rateLimit({ ...limiterOptions, limit: 2000, skip: (req) => !isPublicRead(req) }));
app.use(rateLimit({ ...limiterOptions, limit: 400, skip: isPublicRead }));

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

if (isConfigured()) {
  const publicUrl = process.env.R2_PUBLIC_URL.replace(/\/$/, '');
  app.get('/uploads/:filename', (req, res, next) => {
    const filename = req.params.filename;
    if (!filename || filename !== path.basename(filename) || filename.includes('..')) return next();
    res.redirect(302, `${publicUrl}/${encodeURIComponent(filename)}`);
  });
}
app.use('/uploads', express.static(upload.UPLOAD_DIR));

app.get('/', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'toronto API is running.',
    phase: 'Phase 5 - Products & Collections Complete',
  });
});

// TEMPORARY: remove after verifying the client IP
app.get('/api/ip-check', (req, res) => {
  res.json({ ip: req.ip, forwarded: req.headers['x-forwarded-for'] });
});

app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/affiliates', require('./routes/affiliateRoutes'));
app.use('/api/admin', require('./routes/adminRoutes'));
app.use('/api/orders', require('./routes/orderRoutes'));
app.use('/api/products', require('./routes/productRoutes'));
app.use('/api/gift-boxes', require('./routes/giftBoxRoutes'));
app.use('/api/promotions', require('./routes/promotionRoutes'));
app.use('/api/collections', require('./routes/collectionRoutes'));
app.use('/api/homepage-content', require('./routes/homepageContentRoutes'));

app.use((req, res) => res.status(404).json({ success: false, message: 'Route not found' }));
app.use(errorMiddleware);

module.exports = app;