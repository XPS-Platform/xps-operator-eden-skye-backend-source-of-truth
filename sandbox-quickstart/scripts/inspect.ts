import { config } from 'dotenv';
import { Sandbox } from '@vercel/sandbox';
import { fileURLToPath } from 'node:url';
import { TARGET, credentials, safeError } from '../lib/target.js';

config({ path: fileURLToPath(new URL('../.env.local', import.meta.url)), quiet: true, override: true });
try {
  const sandbox = await Sandbox.get({ ...credentials(), name: TARGET.sandboxName, resume: false });
  console.log(JSON.stringify({
    name: sandbox.name,
    status: sandbox.status,
    persistent: sandbox.persistent,
    networkPolicy: sandbox.networkPolicy,
    snapshotExpiration: sandbox.snapshotExpiration,
    keepLastSnapshots: sandbox.keepLastSnapshots,
    snapshotId: sandbox.currentSnapshotId ?? null,
  }, null, 2));
} catch (error) {
  console.error(safeError(error));
  process.exitCode = 1;
}
