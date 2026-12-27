# Traitor Trace — crypto-lab

Broadcast encryption · subset-cover revocation · traitor tracing (Naor–Naor–Lotspiech 2001)

## What It Is

An interactive demonstration of **broadcast encryption with stateless receivers**: one
ciphertext for the authorized subscribers, revocation without replacing their keys, and a
simulated decoder trace that can implicate a subscriber credential under the exercise's assumptions.
A credential result does not identify the person who built or used a decoder.

The construction is the Naor–Naor–Lotspiech (NNL 2001) subset-cover framework over a 16-leaf
binary tree of subscribers, with **both** canonical instantiations built and compared:

- **Complete Subtree (CS)** — one HKDF-SHA-256–derived key per tree node; each subscriber
  holds its 5 path keys; for `0 < r < N`, covers cost at most `r·log₂(N/r)` header entries.
- **Subset Difference (SD)** — GGM-style labels derived with HMAC-SHA-256 walks; each
  subscriber holds 10 labels plus a full-set key; covers cost at most `2r−1` entries,
  independent of N for `r ≥ 1`. Both methods use one full-set entry at `r = 0` and zero entries
  at `r = N`.

Receivers in this exercise keep their setup keys across broadcasts and can open a new
authorized broadcast after missing earlier ones. This is the stateless-receiver model
described by [Naor–Naor–Lotspiech, §1](https://www.wisdom.weizmann.ac.il/~naor/PAPERS/2nl.pdf).

Payloads and key wraps use WebCrypto **AES-256-GCM**. A subscriber with no usable header entry
stops before GCM. An attempted key unwrap or payload open has its own tag result. The in-memory cover has no whole-header authentication or sender signature. The access verdict compares this receiver’s outcome with the current revocation setting.
The wrap counter includes IV, encrypted key and tag, and excludes identifiers, framing and
the payload. Tracing is black-box: crafted probe ciphertexts (dud
session keys wrapped in perfectly valid GCM entries) plus a binary search over where the
pirate box goes silent.

**Security model, honestly scoped:** confidentiality against any coalition of revoked
subscribers (no collusion bound); tracing to one configured credential when the toy decoder
has an eligible credential and always decrypts what it can; and a demonstrated **failure** of this
simple tracer against an evasive coalition — including framing an innocent subscriber. This
traces *keys*, not media: a pirate who re-streams decrypted content is outside the scheme's
power. **Not production crypto — a teaching demo** (16 subscribers instead of millions; the
"pirate decoder" is a transparent software box you assemble from real subscriber keys).

After the four exhibits, the page has a **Python Challenge**: you write the answers of a
two-traitor pirate box yourself and measure how often they make the lab's tracer name an innocent
subscriber that the game chose.

## Exhibits

1. **The naive corner** — both baselines with real key wraps: one shared group key (1-entry
   header, with a fresh group key wrapped once for each of the 15 remaining subscribers on
   revocation). The revocation example uses the replacement group key for one broadcast wrap,
   with the 15 one-time distribution wraps counted separately. Each view generates a fresh
   example. The other baseline wraps the session key once per authorized recipient on every
   broadcast.
2. **The subset cover** — the headline mechanism. Click subscribers to revoke; the CS and SD
   cover *subtrees light up as regions on the tree* (SD exclusions painted back out), and the
   wrap count depends on the selected pattern. Revoking #7 and #12 uses 2 SD wraps or 6 CS
  wraps, compared with 14 per-recipient wraps. In SD, a merge replaces two leaves of the reduced
  tree with their common ancestor, so later merges can use internal nodes of the original tree.
  Revoking #1, #2, and #5 demonstrates this and gives 3 SD wraps or 4 CS wraps. All sixteen
   decoders are tested against the real ciphertext. The summary reports how many outcomes
   matched the access rule for that broadcast and flags unexpected results. Selecting a
   subscriber highlights its membership chain up to its one covering subset and compares both sides byte-for-byte:
   the session key it unwrapped vs. the one the center generated. The subscriber uses a stored
   or derived subset key to unwrap that session key. Each detail view renders the
   **header scan, any tag result, and this broadcast’s access verdict as separate indicators**.
   A forced wrong-key demonstration is separately labeled and requires a nonempty header.
   The displayed fingerprint identifies the saved setup key ring. The editor preserves the
   submitted UTF-8 text, including an empty message, a leading literal U+FEFF or line breaks.
   The editor represents line breaks as LF and accepts up to 120 UTF-16 code units. Longer
   drafts stay in the field and pause the broadcast until shortened.
3. **The tracing** — build a pirate decoder from any subscribers' key sets. It opens a
   subscribers-only broadcast (crypto: valid ✓ / verdict: BREACH ✗), then the simulation
   reports a subscriber credential under its decoder assumptions. Trace-and-revoke checks
   whether the simulated decoder retains access after that credential is revoked.
4. **Collusion — the honest limit** — two revoked subscribers cannot open a new broadcast
   with their pooled keys. An earlier broadcast stays readable with the keys that could open it.
   A "look through the box's eyes" view shows one probe from the decoder's side
   (one of its entries opens the payload, the other authenticates but yields a dud — an
   difference from ordinary broadcasts in the model). The
   25-run classroom comparison counts candidate credentials. Under the out-of-model decoder
   strategy, a candidate can fall outside the credentials configured in the fixture. The histogram
   cannot establish who copied or used a key. The page explains the limits of the classroom
   tracer and the conditions of the full NNL procedure.
5. **Challenge** — write the box's answers in Python, in the page or with the take-home kit,
   so that the tracer names the game's innocent target. See
   [Challenge: frame an innocent subscriber](#challenge-frame-an-innocent-subscriber).

Plus context panels: the licensed-database framing (per-institution keys, lapsed
subscriptions, leaked proxy credentials — same math), and AACS on Blu-ray (subset difference
in the Media Key Block, the 2007 processing-key leak, what revocation could and could not do).

## Challenge: frame an innocent subscriber

After Exhibit 4 the page offers one exercise (Build, Advanced) in student-written Python. Every
game makes a new master key and new keys for all 16 subscribers, picks a new **target** from #2
to #15 and two new **traitors**, one numbered below and one above the target. The pirate box
holds the two traitors' real key rings.

- **The program receives** `oracle.info()` — `{"subscribers": 16, "traitors": [low, high],
  "target": t}`, free, up to 8 calls — and `oracle.look(b)` for b from 0 to 16, up to 17 calls:
  what the box sees on probe b (`"lower"` and `"higher"` are `"opens"` or `"dud"`, and
  `"detected"` is true when its two entries disagree). Looking does not change the trace.
- **It returns** `def build_input(oracle) -> list[bool]`: at most 6 answers, one for each probe
  that the box detects, in the order in which the tracer sends them. `True` decrypts, `False`
  stays silent; when the list runs out, the box decrypts.
- **The judge** is the lab's own code: `traceTraitor` runs once with the `evasive` strategy, and
  `pirateDecode` reads the list in place of its coin. The game is won when the tracer names the
  target. Naming one of the traitors, or another innocent subscriber, loses. Afterwards the
  named credential is revoked and a new subset-difference broadcast is made, and the record says
  how many of the box's key sets still open it.
- **Predicted results.** The worked solution follows the tracer's public binary search and
  answers each detected probe b with `b < target`, as subscriber #target would: 100% of games.
  The traitors are drawn so that the box detects all 4 probes on the way to the target, so a list
  of random answers wins 1 game in 16 and the best fixed list 1 in 14. The starter's empty list
  and the control that decrypts every detected probe both behave like the higher traitor alone
  and win 0%. A box with one key set never detects a probe and is always traced to that key set.
- **Take-home kit**: `python/` (also served as `traitor-trace-python-kit.zip`) has the starter, the
  solution, a separate Python version of the game (`oracle.py`, with a small AES-256-GCM in
  `labkit/aes_gcm.py` checked against the GCM specification's test cases) and `run_game.py`.
  `python/fixtures/frame-innocent.json` holds values made with the `cryptography` package,
  OpenSSL and a hand calculation; the TypeScript tests and the kit tests both reproduce them.
  Run only your own or trusted Python files. The native kit executes them with your local account’s permissions.

This shows a limit of the lab's simple tracer, which sends one probe per boundary. The tracing
procedure of Naor, Naor and Lotspiech repeats its probes and works with decryption
probabilities; the game does not test it. A trace names a credential, not a person.

## When to Use It

- Teaching how one payload ciphertext can serve an arbitrary authorized subset. Wrapping
  savings depend on the revocation pattern. With alternating revoked leaves, Complete
  Subtree needs one wrap per remaining subscriber. Setup keys stay in place.
- Showing the difference between a cryptographic result and a security verdict — forged/pirate
  decryptions that *succeed* are rendered as alarms, not green checkmarks.
- Demonstrating black-box traitor tracing and its precise limits, including a live false
  accusation past the collusion guarantee.
- **Do NOT use it** to protect real content, to size a production broadcast system, or to
  treat this tracer's output as evidence — Exhibit 4 exists to show you exactly why.

## Live Demo

**<https://systemslibrarian.github.io/crypto-lab-traitor-trace/>**

Revoke subscribers by clicking tree leaves, switch CS/SD covers, broadcast your own message,
build a pirate decoder, run the trace, and push the tracer past its guarantee.

The classroom settings are linkable: **Copy scenario link** serializes the method, revocation
set, selected subscriber, decoder composition, and the collusion strategy + PRNG seed into
the URL hash (e.g. `#m=sd&r=7,12&s=1&ca=4&cb=13&st=evasive&seed=424242`), so a lecture
slide or issue report can restore those settings. The selection comes from the last built
decoder, including an explicitly empty one. Open the link in a new tab to load all the scenario settings with the default message and fresh keys. In an open tab, a cover link applies the method, revocations and selected receiver while keeping the current broadcast draft. Use at most one setting each for the method, revocation list and selected receiver. Repeated or invalid cover settings pause the broadcast and tell the learner which controls can resolve the problem.
The copied link includes only supported settings, omitting incoming query parameters and unfamiliar fragments. If a shareable setting changes after a successful copy, the status asks you to copy again. The same cleaned link is available when clipboard access fails. The seeded histogram can be reproduced separately from the broadcast bytes.

## What Can Go Wrong

- **Endpoint leaks aren't fixable by crypto** — a paying subscriber can re-share what it
  legitimately decrypted; AACS's history is the case study.
- **Revocation is forward-only** — new headers exclude the compromised keys; old ciphertexts
  already published stay decryptable by them.
- **Naive tracing can name a credential outside the configured set.** Matching results for a
  strategy outside the model provide evidence only about the sampled runs. The NNL procedure
  has its own assumptions, and identifying a person requires separate evidence.
- **A wrong cover is a catastrophe** — a subset that accidentally contains a revoked leaf
  re-admits it. The test suite checks the partition property exhaustively for every single
  and pairwise revocation and random larger sets.

## Real-World Usage

AACS (Blu-ray) uses the subset-difference family, derives keys with AES-G3, and signs the
Media Key Block. This classroom exercise uses HMAC-SHA-256 and AES-GCM. Its in-memory header
has no publisher signature or whole-header authentication.
See [AACS Common Cryptographic Elements, §§3.2.2–3.2.5](https://aacsla.com/wp-content/uploads/2019/02/AACS_Spec_Common_Final_0953.pdf).
The same pattern —
stateless receivers, tree-derived keys, cover-based revocation — appears in pay-TV
conditional access and licensed-content distribution generally.

## How to Run Locally

```bash
npm ci
npm run dev            # Vite dev server
npm test               # 20 Python kit tests, then 75 Vitest unit tests (incl. 10 spec KATs)
npm run test:coverage  # the Vitest tests, with v8 coverage thresholds on src/core
npm run build          # typecheck + production build
npm run test:a11y      # behavior specs + axe WCAG 2.1 A/AA, both themes (port 4673)
npm run check:budget   # gzip bundle-size budget against dist/
npm run test:challenge-mutations  # 42 deliberate mistakes in the Challenge game, each must be caught
```

Set `ALL_BROWSERS=1` to add Firefox and WebKit to the Playwright run (CI always does).
See `CONTRIBUTING.md`, `DESIGN.md` (paper-to-code map + invariants), and `SECURITY.md`.

## Build & Verify

- **75 unit tests** (Vitest): 57 colocated in `src/core/*.test.ts`, including **10 spec KATs**,
  6 in `src/ui/`, and 12 for the Challenge game in `src/challenge/frame-innocent.test.ts`. The spec KATs are
  RFC 5869 HKDF-SHA-256 cases 1–3, RFC 4231 HMAC-SHA-256 cases 1–2, FIPS 180 SHA-256, and
  NIST AES-256-GCM test cases 13–16 (`src/core/kats.test.ts`).
- Scheme tests cover: cover-partition correctness for both methods (all singletons, all 120
  pairs, random sets of every size), GGM label derivation matching the center with fail-closed
  non-member derivation, broadcast round-trips, revoked-key pooling, exact single-traitor
  tracing for all 16 subscribers, coalition tracing, trace-and-revoke, and a passing test that
  the evasive-coalition flaw **does** frame an innocent (the deliberately-exhibited failure).
- **The Challenge** has its own checks: 20 Python kit tests (`npm run test:python`), the browser
  spec `e2e/challenge.spec.ts`, two Challenge states in the accessibility gate, and
  `npm run test:challenge-mutations`, which makes 42 deliberate mistakes in the game, one at a
  time, and requires the named test to fail for each.
- **Coverage thresholds** are enforced on the crypto core (`npm run test:coverage`, v8
  provider: ≥90% statements/functions/lines, ≥85% branches on `src/core`).
- **Browser behavior is regression-tested**, not just scanned: `e2e/behavior.spec.ts` asserts
  the rendered numbers and verdicts (SD=2/CS=6/naive=14 for the preset revocation, the
  LOCKED OUT and BREACH verdict cards, the full trace-accuse-revoke-die flow, and a
  seed-reproducible collusion histogram) alongside the axe scans in `e2e/a11y.spec.ts`.
- **Two workflows**: `ci.yml` runs everything on pull requests (Node 22 + 24, coverage,
  bundle budget, Chromium/Firefox/WebKit plus a mobile viewport); `deploy.yml` re-runs
  tests, build, and the a11y gate on `main` and only then publishes to GitHub Pages.

## Performance

Everything is interactive-speed in the browser: a full broadcast plus sixteen decryption
attempts is ~40 AES-GCM operations, and the 25-trace collusion run is a few thousand WebCrypto
calls (a second or two). Key setup derives all sixteen key rings from one 32-byte seed at page
load. These claims are kept true by CI: a gzip bundle-size budget (`npm run check:budget`)
fails the build if the demo bloats. The Challenge panel and the Python loader are fetched
later — the panel when its section comes near the screen or a Challenge link is opened, the
loader on the first Run — and each has its own limit in the same check.

---

*Part of the [Crypto Lab](https://crypto-lab.systemslibrarian.dev/) suite.*

*"So whether you eat or drink or whatever you do, do it all for the glory of God." — 1 Corinthians 10:31*

## Further reading

<!-- BEGIN GENERATED FURTHER READING -->

The research papers and specifications behind this lab: where each construction comes from, the attacks and analyses that test it, and the standards it follows. Each note says what that source adds to this lab.

- **Original subset-cover paper.** Dalit Naor, Moni Naor, Jeff Lotspiech. Revocation and Tracing Schemes for Stateless Receivers. Advances in Cryptology – CRYPTO 2001, pp. 41–62, 2001. [doi:10.1007/3-540-44647-8_3](https://doi.org/10.1007/3-540-44647-8_3). Defines the subset-cover framework for stateless receivers and its two binary-tree methods, Complete Subtree and Subset Difference, which Exhibit 2 computes, and a tracing procedure of which the tracer in Exhibits 3 and 4 is a simplified form.
- **Original traitor-tracing paper.** Benny Chor, Amos Fiat, Moni Naor. Tracing Traitors. Advances in Cryptology – CRYPTO 1994, pp. 257–270, 1994. [doi:10.1007/3-540-48658-5_25](https://doi.org/10.1007/3-540-48658-5_25). Introduces traitor tracing with pay television as the motivating case: when a pirate decoder is found, reveal the source of its decryption keys, the question Exhibit 3 asks of the box you build.
- **Self-protecting pirate decoders.** Aggelos Kiayias, Moti Yung. Self Protecting Pirates and Black-Box Traitor Tracing. Advances in Cryptology – CRYPTO 2001, pp. 63–79, 2001. [doi:10.1007/3-540-44647-8_4](https://doi.org/10.1007/3-540-44647-8_4). Models a pirate decoder that protects itself against black-box tracing and gives a condition a scheme must meet to trace such boxes, the kind of probe-detecting box that Exhibit 4 runs and that the Challenge asks you to program.
- **Pirate evolution attack on subset-cover schemes.** Aggelos Kiayias, Serdar Pehlivanoglu. Pirate Evolution: How to Make the Most of Your Traitor Keys. Advances in Cryptology – CRYPTO 2007, pp. 448–465, 2007. [doi:10.1007/978-3-540-74143-5_25](https://doi.org/10.1007/978-3-540-74143-5_25). Shows how a pirate holding a few traitor keys can build a series of decoders from parts of those keys, so that a new decoder appears after each round of trace-and-revoke; read it after the trace-and-revoke step of Exhibit 3.
- **Pirates 2.0 attack.** Olivier Billet, Duong Hieu Phan. Traitors Collaborating in Public: Pirates 2.0. Advances in Cryptology – EUROCRYPT 2009, pp. 189–205, 2009. [doi:10.1007/978-3-642-01001-9_11](https://doi.org/10.1007/978-3-642-01001-9_11). Shows that traitors who each publish only a small part of their secret keys can stay anonymous, so the coalition behind a pirate decoder can grow beyond the size the classical tracing model assumes; compare the pooled keys of Exhibit 4.
- **AES component.** National Institute of Standards and Technology (US). Advanced Encryption Standard (AES). FIPS 197, updated 2023. [doi:10.6028/NIST.FIPS.197-upd1](https://doi.org/10.6028/NIST.FIPS.197-upd1). The defining AES construction specification for the component named in the lab.
- **HKDF component.** Hugo Krawczyk, Pasi Eronen. HMAC-based Extract-and-Expand Key Derivation Function (HKDF). RFC 5869, 2010. [doi:10.17487/RFC5869](https://doi.org/10.17487/RFC5869). The extract-and-expand key-derivation specification.

<!-- END GENERATED FURTHER READING -->

The page and this list share `src/reading.json`. Run `npm run reading:write` in the application directory after editing it; the build runs `npm run reading:check`. [The verification record](docs/doi-verification.json) records bibliographic metadata and editions. Existing cryptographic code and dated research claims are unchanged.

## Related demos

<!-- BEGIN GENERATED RELATED DEMOS -->

- [MLS Group](https://systemslibrarian.github.io/crypto-lab-mls-group/)
- [Envelope KMS](https://systemslibrarian.github.io/crypto-lab-envelope-kms/)
- [Attribute Gate](https://systemslibrarian.github.io/crypto-lab-attribute-gate/)
- [TESLA Broadcast](https://systemslibrarian.github.io/crypto-lab-tesla-broadcast/)
- [DVD Scramble](https://systemslibrarian.github.io/crypto-lab-dvd-scramble/)

<!-- END GENERATED RELATED DEMOS -->
