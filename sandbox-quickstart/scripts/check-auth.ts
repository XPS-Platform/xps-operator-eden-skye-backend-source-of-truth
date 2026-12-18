import { config } from 'dotenv';
import { fileURLToPath } from 'node:url';
import { TARGET, assertLinkedTarget, assertOidcPresent, safeError } from '../lib/target.js';

config({ path: fileURLToPath(new URL('../.env.local', import.meta.url)), quiet: true, override: true });
try {
  assertLinkedTarget();
  assertOidcPresent();
  console.log(`Target verified: ${TARGET.account}/${TARGET.project}`);
  console.log('VERCEL_OIDC_TOKEN present: true');
} catch (error) {
  console.error(safeError(error));
  process.exitCode = 1;
}
