const crypto = require('crypto');

const config = () => ({
  accountId: process.env.R2_ACCOUNT_ID?.trim(),
  accessKeyId: process.env.R2_ACCESS_KEY_ID?.trim(),
  secretAccessKey: process.env.R2_SECRET_ACCESS_KEY?.trim(),
  bucket: process.env.R2_BUCKET?.trim(),
  publicUrl: String(process.env.R2_PUBLIC_URL || '').trim().replace(/\/$/, ''),
});

const hasAnyConfig = () => ['R2_ACCOUNT_ID', 'R2_ACCESS_KEY_ID', 'R2_SECRET_ACCESS_KEY', 'R2_BUCKET', 'R2_PUBLIC_URL']
  .some((key) => Boolean(process.env[key]?.trim()));

const isConfigured = () => {
  const { accountId, accessKeyId, secretAccessKey, bucket, publicUrl } = config();
  return Boolean(accountId && accessKeyId && secretAccessKey && bucket && publicUrl);
};

const assertConfigured = () => {
  if (isConfigured()) return;
  const envNames = {
    accountId: 'R2_ACCOUNT_ID',
    accessKeyId: 'R2_ACCESS_KEY_ID',
    secretAccessKey: 'R2_SECRET_ACCESS_KEY',
    bucket: 'R2_BUCKET',
    publicUrl: 'R2_PUBLIC_URL',
  };
  const missing = Object.entries(config()).filter(([, value]) => !value).map(([key]) => envNames[key]);
  const error = new Error(`R2 storage is not configured. Missing: ${missing.join(', ')}.`);
  error.statusCode = 503;
  throw error;
};

const awsEncode = (value) => encodeURIComponent(value).replace(/[!'()*]/g, (character) => `%${character.charCodeAt(0).toString(16).toUpperCase()}`);
const encodeKey = (key) => key.split('/').map(awsEncode).join('/');
const hmac = (key, value, encoding) => crypto.createHmac('sha256', key).update(value, 'utf8').digest(encoding);

async function requestR2(method, key, body, contentType = 'application/octet-stream') {
  assertConfigured();
  const { accountId, accessKeyId, secretAccessKey, bucket } = config();
  const host = `${accountId}.r2.cloudflarestorage.com`;
  const pathname = `/${awsEncode(bucket)}/${encodeKey(key)}`;
  const url = `https://${host}${pathname}`;
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = crypto.createHash('sha256').update(body || Buffer.alloc(0)).digest('hex');
  const canonicalHeaders = `content-type:${contentType.trim()}\nhost:${host}\nx-amz-content-sha256:${payloadHash}\nx-amz-date:${amzDate}\n`;
  const signedHeaders = 'content-type;host;x-amz-content-sha256;x-amz-date';
  const canonicalRequest = [method, pathname, '', canonicalHeaders, signedHeaders, payloadHash].join('\n');
  const scope = `${dateStamp}/auto/s3/aws4_request`;
  const stringToSign = ['AWS4-HMAC-SHA256', amzDate, scope, crypto.createHash('sha256').update(canonicalRequest).digest('hex')].join('\n');
  const dateKey = hmac(`AWS4${secretAccessKey}`, dateStamp);
  const regionKey = hmac(dateKey, 'auto');
  const serviceKey = hmac(regionKey, 's3');
  const signingKey = hmac(serviceKey, 'aws4_request');
  const signature = hmac(signingKey, stringToSign, 'hex');
  const authorization = `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const response = await fetch(url, {
    method,
    headers: {
      Authorization: authorization,
      'Content-Type': contentType,
      'x-amz-content-sha256': payloadHash,
      'x-amz-date': amzDate,
    },
    ...(method === 'PUT' ? { body } : {}),
  });
  if (!response.ok) {
    const details = (await response.text()).slice(0, 500);
    const error = new Error(`R2 ${method} failed (${response.status}): ${details}`);
    error.statusCode = response.status >= 500 ? 502 : response.status;
    throw error;
  }
}

async function putObject(key, body, contentType) {
  await requestR2('PUT', key, body, contentType);
  return `${config().publicUrl}/${encodeKey(key)}`;
}

async function deleteObject(key) {
  if (!key) return;
  await requestR2('DELETE', key, null);
}

function keyFromUploadUrl(value) {
  if (typeof value !== 'string' || !value) return null;
  if (value.startsWith('/uploads/')) return value.slice('/uploads/'.length);
  try {
    const url = new URL(value);
    const publicUrl = new URL(config().publicUrl);
    if (url.origin === publicUrl.origin && url.pathname.startsWith(`${publicUrl.pathname.replace(/\/$/, '')}/`)) {
      return decodeURIComponent(url.pathname.slice(publicUrl.pathname.replace(/\/$/, '').length + 1));
    }
    if (url.pathname.startsWith('/uploads/')) return decodeURIComponent(url.pathname.slice('/uploads/'.length));
  } catch {}
  return null;
}

function publicObjectUrl(key) {
  const { publicUrl } = config();
  return publicUrl ? `${publicUrl}/${encodeKey(key)}` : `/uploads/${key}`;
}

module.exports = { isConfigured, hasAnyConfig, putObject, deleteObject, keyFromUploadUrl, publicObjectUrl, assertConfigured };
