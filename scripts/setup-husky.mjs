import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const rootDir = resolve(__dirname, '..');

if (process.env.CI || process.env.NODE_ENV === 'production') {
    process.exit(0);
}

if (!existsSync(resolve(rootDir, '.git'))) {
    process.exit(0);
}

try {
    const { default: husky } = await import('husky');
    husky();
} catch {
    // DevDependencies mungkin tidak terpasang (misalnya npm ci --omit=dev di shared hosting).
    process.exit(0);
}
