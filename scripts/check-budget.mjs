// Bundle-size budget: fails CI if the shipped demo bloats past what a
// classroom connection should have to download. Run after `npm run build`.
//
// The three totals below are the original budget and still count every file
// in dist/assets. The Python Challenge arrives later, in files of its own: the
// panel when its section comes near the screen (or at once for a Challenge
// link), and the Python loader on the first Run. Each of those has its own
// limit as well, and the page itself must load only its entry script.
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { gzipSync } from 'node:zlib'

const DIST = new URL('../dist', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')
const BUDGETS_GZIP = { '.js': 100_000, '.css': 20_000, '.html': 30_000 }
const DEFERRED_GZIP = [
  { name: 'late Challenge panel', file: /^student-challenge-.*\.js$/, budget: 36_000 },
  { name: 'late Python loader', file: /^runtime-.*\.js$/, budget: 12_000 },
]

let failed = false
const totals = {}
const assets = readdirSync(join(DIST, 'assets'))
for (const file of assets.map((f) => join('assets', f)).concat('index.html')) {
  const ext = file.slice(file.lastIndexOf('.'))
  if (!(ext in BUDGETS_GZIP)) continue
  totals[ext] = (totals[ext] ?? 0) + gzipSync(readFileSync(join(DIST, file))).length
}
for (const [ext, budget] of Object.entries(BUDGETS_GZIP)) {
  const size = totals[ext] ?? 0
  const ok = size <= budget
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${ext.padEnd(5)} ${size} B gzipped (budget ${budget} B)`)
  if (!ok) failed = true
}

for (const { name, file, budget } of DEFERRED_GZIP) {
  const own = assets.filter((f) => file.test(f))
  if (own.length !== 1) {
    console.log(`FAIL ${name}: expected one file, found ${own.length}`)
    failed = true
    continue
  }
  const size = gzipSync(readFileSync(join(DIST, 'assets', own[0]))).length
  const ok = size <= budget
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${name} ${size} B gzipped (budget ${budget} B)`)
  if (!ok) failed = true
}

// The deferred files stay deferred: the page loads the entry script only, and
// the entry imports none of them at once.
const loaded = [...readFileSync(join(DIST, 'index.html'), 'utf8').matchAll(/assets\/([^"']+\.js)/g)].map((m) => m[1])
const entry = loaded.length === 1 && /^index-.*\.js$/.test(loaded[0]) ? loaded[0] : null
if (!entry) {
  console.log(`FAIL the page must load its entry script only, but it loads: ${loaded.join(', ') || 'nothing'}`)
  failed = true
} else {
  const eager = [...readFileSync(join(DIST, 'assets', entry), 'utf8').matchAll(/(?:from|import)\s*["'`]\.\/([^"'`]+)["'`]/g)].map((m) => m[1])
  if (eager.length > 0) {
    console.log(`FAIL the entry script also loads ${eager.join(', ')} at once`)
    failed = true
  } else {
    console.log('OK   the Challenge and the Python loader are loaded later, not with the page')
  }
}

if (failed) {
  console.error('Bundle-size budget exceeded — see above.')
  process.exit(1)
}
