// Keeps the docs honest: fails if they point at files or functions that no longer exist, or if a playable zone
// is missing from the level plan. Runs in the git hooks and in CI (`npm run check:docs`).
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const DOCS = ['README.md', 'CONTRIBUTING.md', ...readdirSync('docs').filter((f) => f.endsWith('.md')).map((f) => `docs/${f}`)]
  .filter(existsSync);
// Paths that are generated or local-only (art references, build output), so docs may mention them freely.
const LOCAL_ONLY = /^(art\/|public\/assets\/|dist\/|\.env|node_modules|graphify-out)/;

const srcFiles = (dir) => readdirSync(dir, { withFileTypes: true })
  .flatMap((d) => (d.isDirectory() ? srcFiles(join(dir, d.name)) : /\.(ts|mjs|js)$/.test(d.name) ? [join(dir, d.name)] : []));
// Code plus CI config and the env template (docs mention the variables they define).
const code = [...['src', 'scripts', 'tests', 'e2e'].filter(existsSync).flatMap(srcFiles), '.github/workflows/ci.yml', '.env.example']
  .filter(existsSync).map((f) => readFileSync(f, 'utf8')).join('\n');

const problems = [];
for (const doc of DOCS) {
  const text = readFileSync(doc, 'utf8').replace(/```[\s\S]*?```/g, ''); // commands in code blocks are not references
  for (const [, ref] of text.matchAll(/`([^`\s]+)`/g)) {
    // A repo path: has a slash or a known extension, no spaces, no wildcards.
    if (/^[\w.\-/]+\.(ts|mjs|js|json|md|rules|yml|png|webp)$|^[\w.-]+\/[\w./-]*$/.test(ref) && !ref.includes('*')) {
      if (!LOCAL_ONLY.test(ref) && !existsSync(ref.replace(/\/$/, ''))) problems.push(`${doc}: \`${ref}\` no existe`);
      continue;
    }
    // A function or constant name (camelCase or UPPER_CASE, at least one capital or underscore): must exist in the code.
    if (/^[a-z]+[A-Z]\w*$|^[A-Z][A-Z0-9]*_[A-Z0-9_]+$/.test(ref) && !new RegExp(`\\b${ref}\\b`).test(code))
      problems.push(`${doc}: \`${ref}\` no aparece en el código`);
  }
}

// Every zone of the campus walk has to be in the level plan.
const plan = existsSync('docs/niveles.md') ? readFileSync('docs/niveles.md', 'utf8') : '';
const story = readFileSync('src/story.ts', 'utf8');
const campus = story.slice(story.indexOf('export const CAMPUS'));
for (const [, name] of campus.matchAll(/\{ name: '([^']+)'/g))
  if (!plan.includes(name)) problems.push(`docs/niveles.md: falta la zona "${name}" que está en src/story.ts`);

if (problems.length) {
  console.error(`Documentación desactualizada (${problems.length}):\n  ${problems.join('\n  ')}`);
  process.exit(1);
}
console.log(`Documentación al día (${DOCS.length} archivos).`);
