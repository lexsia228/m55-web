import * as esbuild from 'esbuild';
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'test-output');
mkdirSync(outDir, { recursive: true });

const stubs = join(root, 'test/harness/stubs');
const shared = {
  bundle: true,
  format: 'iife',
  platform: 'browser',
  jsx: 'automatic',
  loader: { '.css': 'empty', '.module.css': 'empty' },
  absWorkingDir: root,
  logLevel: 'warning',
  alias: {
    'next/link': join(stubs, 'next-link.tsx'),
    'next/navigation': join(stubs, 'next-navigation.ts'),
    'next/image': join(stubs, 'empty.mjs'),
    '@vercel/analytics': join(stubs, 'vercel-analytics.ts'),
    '@clerk/nextjs': join(stubs, 'clerk-nextjs.tsx'),
  },
};

await esbuild.build({
  ...shared,
  entryPoints: {
    'core-owner-harness': join(root, 'test/harness/ownerTransitionHarness.tsx'),
    'premium-owner-harness': join(root, 'test/harness/premiumOwnerHarness.tsx'),
    'draft-claim-harness': join(root, 'test/harness/draftClaimHarness.tsx'),
  },
  outdir: outDir,
});

console.log(
  JSON.stringify({
    ok: true,
    bundles: [
      join(outDir, 'core-owner-harness.js'),
      join(outDir, 'premium-owner-harness.js'),
      join(outDir, 'draft-claim-harness.js'),
    ],
  }),
);