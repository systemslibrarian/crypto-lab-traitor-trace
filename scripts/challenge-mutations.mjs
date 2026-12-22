/**
 * One deliberate mistake per entry, in the code that decides who wins the Challenge.
 * check-challenge-mutations.mjs applies them one at a time and requires the named test to fail.
 */
export const sourceFile = 'src/challenge/frame-innocent.ts';
export const testFile = 'src/challenge/frame-innocent.test.ts';

const contract = 'pins the limits and discloses the traitors, the target and nothing else';
const traces = 'runs the lab tracer to the hand-calculated probes and names';
const limits = 'keeps the traitors around the target so that every probe on the way to it is detected';
const fresh = 'draws a new master key, target and traitors for every game, within the limits';
const wins = 'is won by acting like the target in fresh games, and lost by a box that answers every probe';
const conditions = 'wins only when the tracer names the target';
const explain = 'names the first thing that went wrong in plain words';
const look = 'shows through the box’s eyes which probes it detects';
const errors = 'stops the game on a wrong return type, a wrong argument or too many calls';
const record = 'records the probes, the answers and the result of the game';

const FACTS = 'const facts: WireValue = { subscribers: N, traitors: [scenario.low, scenario.high], target: scenario.target };';

export const mutations = [
  // The win condition and the two ways to lose.
  { name: 'any innocent subscriber wins', owner: conditions,
    before: 'won: namedTarget,',
    after: 'won: !namedOwnKeySet,' },
  { name: 'every subscriber outside the box counts as the target', owner: conditions,
    before: 'const namedTarget = named === scenario.target;',
    after: 'const namedTarget = named !== scenario.low && named !== scenario.high;' },
  { name: 'the lower traitor is not counted as a key set of the box', owner: conditions,
    before: 'const namedOwnKeySet = named === scenario.low || named === scenario.high;',
    after: 'const namedOwnKeySet = named === scenario.high;' },
  { name: 'the named subscriber is counted from 0', owner: traces,
    before: 'const named = trace.accused + 1;',
    after: 'const named = trace.accused;' },

  // The box and how it reads the list.
  { name: 'True and False are swapped', owner: traces,
    before: 'return decrypt ? 0 : 1;',
    after: 'return decrypt ? 1 : 0;' },
  { name: 'the list is read from its end', owner: traces,
    before: 'answers[detected]',
    after: 'answers[answers.length - 1 - detected]' },
  { name: 'a box out of answers stays silent', owner: traces,
    before: 'const decrypt = detected < answers.length ? answers[detected] : true;',
    after: 'const decrypt = detected < answers.length ? answers[detected] : false;' },
  { name: 'the box always decrypts what it can and ignores the list', owner: wins,
    before: "const trace = await traceTraitor(scenario.master, box, 'evasive', coin);",
    after: "const trace = await traceTraitor(scenario.master, box, 'greedy', coin);" },
  { name: 'the box holds the higher traitor’s keys twice', owner: traces,
    before: '      await buildUserKeyRing(scenario.master, scenario.low - 1),',
    after: '      await buildUserKeyRing(scenario.master, scenario.high - 1),' },
  { name: 'every answer in the list counts as used', owner: explain,
    before: 'answersUsed: Math.min(detected, answers.length),',
    after: 'answersUsed: answers.length,' },
  { name: 'the named credential is not revoked afterwards', owner: record,
    before: 'new Set([trace.accused])',
    after: 'new Set<number>()' },

  // What is new in every game.
  { name: 'every game has the same master key', owner: fresh,
    before: 'return { master: randomBytes(32), low, high, target };',
    after: 'return { master: new Uint8Array(32), low, high, target };' },
  { name: 'the target is never #15', owner: fresh,
    before: 'const target = 2 + uniformBelow(N - 2);',
    after: 'const target = 2 + uniformBelow(N - 3);' },
  { name: 'the target can be #1, with no subscriber below it', owner: fresh,
    before: 'const target = 2 + uniformBelow(N - 2);',
    after: 'const target = 1 + uniformBelow(N - 1);' },
  { name: 'the lower traitor is always #1', owner: fresh,
    before: 'const low = 1 + uniformBelow(lowerLimit(target));',
    after: 'const low = 1;' },
  { name: 'the higher traitor is always #16', owner: fresh,
    before: 'const high = upperLimit(target) + uniformBelow(N + 1 - upperLimit(target));',
    after: 'const high = N;' },
  { name: 'a probe on the way to the target can lie above the higher traitor', owner: limits,
    before: 'export const upperLimit = (target: number): number => N + 1 - largestPowerOfTwoUpTo(N - target);',
    after: 'export const upperLimit = (target: number): number => N - largestPowerOfTwoUpTo(N - target);' },
  { name: 'a probe on the way to the target can lie below the lower traitor', owner: limits,
    before: 'export const lowerLimit = (target: number): number => largestPowerOfTwoUpTo(target - 1);',
    after: 'export const lowerLimit = (target: number): number => largestPowerOfTwoUpTo(target - 1) + 1;' },

  // What info() discloses, and the limits on calls.
  { name: 'the traitors are disclosed higher first', owner: contract,
    before: FACTS,
    after: 'const facts: WireValue = { subscribers: N, traitors: [scenario.high, scenario.low], target: scenario.target };' },
  { name: 'the target is withheld', owner: contract,
    before: FACTS,
    after: 'const facts: WireValue = { subscribers: N, traitors: [scenario.low, scenario.high], target: 0 };' },
  { name: 'the number of subscribers is wrong', owner: contract,
    before: FACTS,
    after: 'const facts: WireValue = { subscribers: N - 1, traitors: [scenario.low, scenario.high], target: scenario.target };' },
  { name: 'info() refuses an empty list', owner: contract,
    before: '(Array.isArray(argument) && argument.length === 0)',
    after: 'false' },
  { name: 'more free calls than the page says', owner: contract,
    before: 'export const INFO_LIMIT = 8;',
    after: 'export const INFO_LIMIT = 9;' },
  { name: 'the free-call limit is not enforced', owner: errors,
    before: 'publicLimit: INFO_LIMIT,',
    after: 'publicLimit: INFO_LIMIT + 1,' },
  { name: 'one look more than the page says', owner: contract,
    before: 'export const LOOK_LIMIT = N + 1;',
    after: 'export const LOOK_LIMIT = N + 2;' },
  { name: 'the look limit is not enforced', owner: errors,
    before: 'budget: LOOK_LIMIT,',
    after: 'budget: LOOK_LIMIT + 1,' },
  { name: 'info() accepts an argument', owner: errors,
    before: 'if (!empty) throw',
    after: 'if (false && !empty) throw' },

  // What look(b) shows, and which b it accepts.
  { name: 'look swaps opens and dud', owner: look,
    before: "(outcome.opened ? 'opens' : 'dud')",
    after: "(outcome.opened ? 'dud' : 'opens')" },
  { name: 'look always reports a detected probe', owner: look,
    before: 'detected: seen.detected };',
    after: 'detected: true };' },
  { name: 'look shows the next probe', owner: look,
    before: 'const probe = await makeProbe(scenario.master, boundary, `probe boundary=${boundary}`);',
    after: 'const probe = await makeProbe(scenario.master, boundary + 1, `probe boundary=${boundary}`);' },
  { name: 'look accepts probe 17', owner: errors,
    before: 'raw < 0 || raw > N)',
    after: 'raw < 0 || raw > N + 1)' },
  { name: 'look accepts probe -1', owner: errors,
    before: 'raw < 0 || raw > N)',
    after: 'raw < -1 || raw > N)' },
  { name: 'look accepts a fraction', owner: errors,
    before: '!Number.isInteger(raw) || ',
    after: '' },

  // The returned list.
  { name: 'seven answers are allowed', owner: contract,
    before: 'export const MAX_ANSWERS = 6;',
    after: 'export const MAX_ANSWERS = 7;' },
  { name: 'the answer limit is one too strict', owner: errors,
    before: 'if (raw.length > MAX_ANSWERS) {',
    after: 'if (raw.length >= MAX_ANSWERS) {' },
  { name: 'numbers count as answers', owner: errors,
    before: "if (typeof answer !== 'boolean') {",
    after: "if (typeof answer !== 'boolean' && typeof answer !== 'number') {" },
  { name: 'bytes get the message for other types', owner: errors,
    before: 'if (raw instanceof Uint8Array) {',
    after: 'if (raw instanceof Uint8Array && raw.length > 99) {' },
  { name: 'a dictionary passes as a list', owner: errors,
    before: 'if (!Array.isArray(raw)) {',
    after: "if (raw === null || typeof raw !== 'object') {" },

  // The words the student reads, and the record.
  { name: 'the two ways to lose are swapped', owner: explain,
    before: 'if (result.namedOwnKeySet) {',
    after: 'if (!result.namedOwnKeySet) {' },
  { name: 'the record leaves out the answers', owner: record,
    before: 'answers: [...answers],',
    after: 'answers: [],' },
  { name: 'the record names the target', owner: record,
    before: 'named: result.named,',
    after: 'named: scenario.target,' },
  { name: 'the record counts the answers used as the detected probes', owner: record,
    before: 'detected_probes: result.detected,',
    after: 'detected_probes: result.answersUsed,' },
];
