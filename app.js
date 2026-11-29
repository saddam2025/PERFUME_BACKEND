require('dotenv').config();

const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const { rateLimit } = require('express-rate-limit');
const upload = require('./middlewares/upload');
const errorMiddleware = require('./middlewares/errorMiddleware');

const app = express();
const allowedOrigins = (process.env.CLIENT_URL || '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);
for (const origin of ['https://perfume-frontend-lyart.vercel.app', 'http://localhost:5173', 'http://localhost:5174', 'http://localhost:5175']) {
  if (!allowedOrigins.includes(origin)) allowedOrigins.push(origin);
}

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({ origin: allowedOrigins, credentials: true }));
app.use(rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 400,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many requests. Please try again later.' },
}));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true, limit: '1mb' }));

app.use('/uploads', express.static(upload.UPLOAD_DIR));

app.get('/', (req, res) => {
  res.status(200).json({
    success: true,
    message: 'toronto API is running.',
    phase: 'Phase 5 - Products & Collections Complete',
  });
});

app.use('/api/auth', require('./routes/authRoutes'));
app.use('/api/affiliates', require('./routes/affiliateRoutes'));
app.use('/api/admin', require('./routes/adminRoutes'));
app.use('/api/orders', require('./routes/orderRoutes'));
app.use('/api/products', require('./routes/productRoutes'));
app.use('/api/promotions', require('./routes/promotionRoutes'));
app.use('/api/collections', require('./routes/collectionRoutes'));

app.use('/api/homepage-content', require('./routes/homepageContentRoutes'));
app.use((req, res) => res.status(404).json({ success: false, message: 'Route not found' }));
app.use(errorMiddleware);

module.exports = app;
