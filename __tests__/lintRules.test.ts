/// <reference types="node" />
/**
 * Proves the guard rails in eslint.config.js work: no hard-coded colours in components
 * and screens, and no network calls anywhere in app code.
 */
import { execFileSync } from 'child_process';
import { join } from 'path';

const root = join(__dirname, '..');
const bin = join(root, 'node_modules', 'eslint', 'bin', 'eslint.js');

/** Runs the real ESLint CLI (the Jest VM cannot load the flat config itself). */
async function ruleIds(code: string, file: string): Promise<string[]> {
  let out: string;
  try {
    out = execFileSync(process.execPath, [bin, '--stdin', '--stdin-filename', file, '-f', 'json'], {
      cwd: root,
      input: code,
      encoding: 'utf8',
    });
  } catch (e) {
    out = (e as { stdout: string }).stdout;
  }
  const [res] = JSON.parse(out) as { messages: { ruleId: string | null }[] }[];
  return (res?.messages ?? []).map((m) => m.ruleId ?? 'parse');
}

jest.setTimeout(60_000);

describe('lint guard rails', () => {
  it('blocks a hex colour in a component', async () => {
    const ids = await ruleIds(`export const c = { color: '#FF0000' };\n`, 'src/components/Bad.tsx');
    expect(ids).toContain('no-restricted-syntax');
  });

  it('blocks rgba() in a screen', async () => {
    const ids = await ruleIds(`export const c = 'rgba(0,0,0,.2)';\n`, 'app/bad.tsx');
    expect(ids).toContain('no-restricted-syntax');
  });

  it('allows hex inside src/theme', async () => {
    const ids = await ruleIds(`export const c = '#FF0000';\n`, 'src/theme/extra.ts');
    expect(ids).not.toContain('no-restricted-syntax');
  });

  it('blocks fetch anywhere in app code', async () => {
    const ids = await ruleIds(
      `export const go = () => fetch('https://x.example');\n`,
      'src/domain/bad.ts',
    );
    expect(ids).toContain('no-restricted-globals');
  });

  it('blocks axios', async () => {
    const ids = await ruleIds(
      `import axios from 'axios';\nexport default axios;\n`,
      'src/domain/bad2.ts',
    );
    expect(ids).toContain('no-restricted-imports');
  });
});
