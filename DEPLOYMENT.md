# Toronto deployment

## Vercel frontend

Create a Vercel project with `toronto-frontend` as its Root Directory. Use the Vite defaults:

- Build command: `npm run build`
- Output directory: `dist`
- Environment variable: `VITE_API_BASE_URL=https://<Railway-domain>/api`

The existing `vercel.json` rewrite supports client-side routes. Vite variables are embedded at build time, so redeploy after changing the API URL.

## Railway backend

Create a Railway service with `toronto-backend` as its Root Directory. Railway reads `railway.json`, starts the service with `npm start`, and checks `/` for health. Railway supplies `PORT`; do not hardcode it.

Set these service variables in Railway:

- `NODE_ENV=production`
- `MONGO_URI`: a MongoDB Atlas connection string, with Railway's outbound network access allowed in Atlas.
- `JWT_SECRET`: a long, random private value.
- `CLIENT_URL`: the exact Vercel origin, such as `https://your-store.vercel.app`. Multiple origins can be comma-separated.
- `PAYMOB_API_KEY`, `PAYMOB_INTEGRATION_ID_CARD`, `PAYMOB_IFRAME_ID`, and `PAYMOB_HMAC_SECRET` for card payments. Keep them blank/omitted only if you are not enabling Paymob.
- `MANAGER_EMAIL` is optional.
- `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET=serb`, and `R2_PUBLIC_URL=https://pub-ce8ed0669a9f4814a004cfb45fd4497a.r2.dev` for Cloudflare R2 uploads. Keep the access key and secret only in Railway's backend Variables; never put them in Vercel or commit them.

All new product, collection, and homepage-content image uploads use the shared Multer setup and are stored in the `serb` R2 bucket. Database image values keep their existing `/uploads/<filename>` format; the backend redirects those URLs to the public R2 domain, so no API, schema, or frontend URL migration is needed.

On the first deployment with all R2 variables set, the server copies existing files from the mounted `/app/uploads` volume to R2 before it starts accepting requests. It keeps the original files and reuses each filename, preserving database references; a hidden marker on the volume prevents repeat migration on later restarts. Keep the volume attached until the migration has completed and existing image URLs have been verified. You can also run `npm run migrate:uploads:r2` manually from the backend service; use `-- --force` only if you intentionally need to copy the current volume again.

For local development, set the same R2 variables in the backend's untracked `.env` to exercise R2. If none are set outside production, uploads continue to use the local `uploads/` directory. A partial R2 configuration fails clearly instead of silently saving files to local storage. In production, uploads are rejected until all R2 settings are configured.

After Railway gives you a public domain, set that URL in Vercel's `VITE_API_BASE_URL`, redeploy Vercel, then set the final Vercel URL in Railway's `CLIENT_URL`. Restart/redeploy Railway after changing variables.

Use `.env.example` as a key list for local development. Do not commit real `.env` files or put backend secrets in Vercel. The production credentials still need to be supplied in the corresponding hosting dashboards.
