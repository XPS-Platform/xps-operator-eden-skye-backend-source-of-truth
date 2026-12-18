import { config } from 'dotenv';
import { Sandbox } from '@vercel/sandbox';
import { mkdir, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { TARGET, QuickstartError, credentials, safeError } from './lib/target.js';

config({ path: fileURLToPath(new URL('.env.local', import.meta.url)), quiet: true, override: true });

async function main(): Promise<void> {
  const sandbox = await Sandbox.getOrCreate({
    ...credentials(),
    name: 'my-sandbox-378924',
    persistent: true,
    networkPolicy: 'deny-all',
    timeout: 120_000,
    snapshotExpiration: 0,
    keepLastSnapshots: { count: 1 },
  });

  let verifiedOutput = false;
  try {
    // getOrCreate ignores creation options when the named sandbox exists.
    // This update must succeed before generated code can be written or run.
    await sandbox.update({
      networkPolicy: 'deny-all',
      persistent: true,
      timeout: 120_000,
      snapshotExpiration: 0,
      keepLastSnapshots: { count: 1 },
    });

    await sandbox.writeFiles([{
      path: '/vercel/generated.mjs',
      content: Buffer.from('console.log("Hello from generated code");\n', 'utf8'),
    }]);

    const result = await sandbox.runCommand({
      cmd: 'node',
      args: ['/vercel/generated.mjs'],
      timeoutMs: 10_000,
    });
    const stdout = await result.stdout();
    const stderr = await result.stderr();
    if (stdout) process.stdout.write(stdout);
    if (stderr) process.stderr.write(stderr);
    if (result.exitCode !== 0) throw new QuickstartError(`Generated code exited with status ${result.exitCode}.`);
    if (stdout.trim() !== 'Hello from generated code') throw new QuickstartError('The expected sandbox output was not observed.');
    verifiedOutput = true;
  } finally {
    // stop() saves the persistent filesystem; it does not delete the sandbox.
    await sandbox.stop();
  }

  if (verifiedOutput) {
    // Write only non-sensitive evidence after execution AND cleanup succeeded.
    const receiptDirectory = new URL('receipts/', import.meta.url);
    await mkdir(receiptDirectory, { recursive: true });
    await writeFile(new URL('latest.json', receiptDirectory), `${JSON.stringify({
      checkedAt: new Date().toISOString(),
      target: `${TARGET.account}/${TARGET.project}`,
      sandboxName: sandbox.name,
      expectedOutput: 'Hello from generated code',
      outputMatched: true,
      commandExitCode: 0,
      stopCompleted: true,
      persistent: sandbox.persistent,
      networkPolicy: sandbox.networkPolicy,
      snapshotExpiration: sandbox.snapshotExpiration,
      snapshotId: sandbox.currentSnapshotId ?? null,
    }, null, 2)}\n`, { mode: 0o600 });
  }
}

main().catch((error: unknown) => {
  console.error(safeError(error));
  process.exitCode = 1;
});
