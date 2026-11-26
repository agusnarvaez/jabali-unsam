// Access requests from the COLABORAR button (Firestore contributors/{uid}) -> invitations to the GitHub repo.
//   node scripts/contributors.mjs               lists the requests that are not collaborators or invited yet
//   node scripts/contributors.mjs ana-dev bob   invites them (gh logged in as the repo admin)
// Reads Firestore with your gcloud login (`gcloud auth login` with an account of the Firebase project).
// With FIRESTORE_EMULATOR_HOST set (e.g. 127.0.0.1:8080) it reads the emulator's demo-jabali instead.
import { execFileSync, execSync } from 'node:child_process';

const REPO = 'agusnarvaez/jabali-unsam';
// triage, not push: with write access anyone could push a branch with a new workflow and read the repo secrets
// (FIREBASE_SERVICE_ACCOUNT). Contributors work from a fork, and PRs from forks don't get secrets.
const PERMISSION = 'triage';
const GITHUB_RE = /^(?=.{1,39}$)[A-Za-z0-9]+(-[A-Za-z0-9]+)*$/; // same as src/firebase/contributors.ts

const gh = (...args) => execFileSync('gh', args, { encoding: 'utf8' }).trim();
const users = process.argv.slice(2);

if (users.length) {
  for (const u of users) {
    if (!GITHUB_RE.test(u)) throw new Error(`Usuario de GitHub inválido: ${u}`);
    gh('api', '-X', 'PUT', `repos/${REPO}/collaborators/${u}`, '-f', `permission=${PERMISSION}`);
    console.log(`Invitado: ${u} (le llega un mail de GitHub)`);
  }
} else {
  const emulator = process.env.FIRESTORE_EMULATOR_HOST;
  const project = emulator ? 'demo-jabali' : (process.env.FIREBASE_PROJECT ?? 'jabali-unsam');
  const base = emulator ? `http://${emulator}` : 'https://firestore.googleapis.com';
  // gcloud is a .cmd on Windows, so it needs a shell; the command is fixed (no user input).
  const token = emulator ? 'owner' : execSync('gcloud auth print-access-token', { encoding: 'utf8' }).trim();

  const requests = [];
  let pageToken = '';
  do {
    const url = `${base}/v1/projects/${project}/databases/(default)/documents/contributors?pageSize=300&pageToken=${pageToken}`;
    const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    if (!res.ok) throw new Error(`Firestore ${res.status}: ${await res.text()}`);
    const page = await res.json();
    for (const d of page.documents ?? []) requests.push({ github: d.fields.github.stringValue, at: d.fields.createdAt.timestampValue });
    pageToken = page.nextPageToken ?? '';
  } while (pageToken);

  const lines = (s) => s.split('\n').filter(Boolean).map((l) => l.toLowerCase());
  const known = new Set([
    ...lines(gh('api', '--paginate', `repos/${REPO}/collaborators`, '--jq', '.[].login')),
    ...lines(gh('api', '--paginate', `repos/${REPO}/invitations`, '--jq', '.[].invitee.login')),
  ]);
  const pending = requests.filter((r) => !known.has(r.github.toLowerCase())).sort((a, b) => a.at.localeCompare(b.at));

  if (!pending.length) console.log(`Sin pedidos nuevos (${requests.length} en total).`);
  for (const r of pending) console.log(`${r.at.slice(0, 10)}  ${r.github.padEnd(39)}  https://github.com/${r.github}`);
  if (pending.length) console.log(`\nPara invitar: node scripts/contributors.mjs ${pending.map((r) => r.github).join(' ')}`);
}
