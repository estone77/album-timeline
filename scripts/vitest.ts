/**
 * Starts Vitest with a normalized working directory (used by `npm test` and `npm run test:watch`).
 *
 * Windows: when the working directory has a lowercase drive letter (VS Code's terminal often
 * gives `c:\…`), Vitest loads its own modules twice, once under `c:/` and once under `C:/`,
 * and every test file fails with "Cannot read properties of undefined (reading 'config')".
 * Windows paths are case-insensitive but Node's module cache is not. Normalizing the
 * cwd inside vite.config.ts is too late (Vitest has already loaded), so this launcher
 * starts Vitest as a child process with an uppercase drive letter. Elsewhere it changes nothing.
 */
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'

const cwd = process.cwd().replace(/^[a-z]:/, (drive) => drive.toUpperCase())
const bin = join(cwd, 'node_modules', 'vitest', 'vitest.mjs')

const result = spawnSync(process.execPath, [bin, ...process.argv.slice(2)], { cwd, stdio: 'inherit' })
process.exit(result.status ?? 1)
