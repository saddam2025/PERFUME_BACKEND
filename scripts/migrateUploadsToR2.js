require('dotenv').config();

const migrateUploadsToR2 = require('../utils/migrateUploadsToR2');

migrateUploadsToR2({ force: process.argv.includes('--force') })
  .then(({ skipped, copied }) => {
    if (skipped) console.log('R2 upload migration was already completed for this volume.');
    else console.log(`Finished: ${copied} file(s) copied to R2. Original volume files were kept.`);
  })
  .catch((error) => {
    console.error(`R2 upload migration failed: ${error.message}`);
    process.exitCode = 1;
  });
