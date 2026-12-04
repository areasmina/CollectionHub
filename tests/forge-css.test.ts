import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// Lives in tests/ (not src/) because it reads files with node:fs, which the app's TypeScript setup does not include.
// Design-system pass step 2 (Dec 4): every Forge style lives in src/features/forge/forge.css. The eight files it replaced
// overrode each other across three cascade layers; this keeps them from coming back.
const gone = [
  'src/styles/styles-12-forge.css',
  'src/styles/ui-10-forge-split-and-lists.css',
  'src/styles/os/os-09-forge.layer.css',
  'src/styles/os/os-14-forge-bar.layer.css',
  'src/features/forge/forge.legacy.css',
  'src/features/forge/Forge.css',
  'src/features/forge/forge-realm.css',
  'src/features/forge/suggestions.css',
];

describe('Forge styles in one file', () => {
  it('forge.css is imported once, from app.css, and the old Forge files are gone', () => {
    const app = readFileSync('src/app.css', 'utf8');
    const legacy = readFileSync('src/legacy.css', 'utf8');
    expect(app.match(/@import '\.\/features\/forge\/forge\.css';/g)).toHaveLength(1);
    expect(legacy).not.toMatch(/forge/i);
    for (const f of gone) expect(existsSync(f), f).toBe(false);
  });

  it('keeps its three cascade groups in order: legacy layer, features layer, then unlayered', () => {
    const css = readFileSync('src/features/forge/forge.css', 'utf8');
    const legacyAt = css.indexOf('@layer legacy {');
    const featuresAt = css.indexOf('@layer features {');
    const realmAt = css.indexOf('/* ===== 3. from forge-realm.css');
    expect(legacyAt).toBeGreaterThan(-1);
    expect(featuresAt).toBeGreaterThan(legacyAt);
    expect(realmAt).toBeGreaterThan(featuresAt);
  });
});
