import type { StudentGame } from 'crypto-lab-hidden-bit/experiments';
import { describe, expect, it } from 'vitest';

import { buildUserKeyRing } from '../core/broadcast';
import { fromHex, toHex, utf8Decode } from '../core/bytes';
import { csNodeKey } from '../core/cs';
import { aesGcmOpen } from '../core/primitives';
import { makeProbe, traceTraitor } from '../core/trace';
import { N } from '../core/tree';
import fixtureText from '../../python/fixtures/frame-innocent.json?raw';
import {
  INFO_LIMIT,
  LOOK_LIMIT,
  MAX_ANSWERS,
  buildBox,
  createFrameInnocentChallenge,
  drawScenario,
  evaluatePlan,
  explainPlan,
  lookAtProbe,
  lowerLimit,
  readAnswers,
  upperLimit,
  type Scenario,
} from './frame-innocent';

interface TraceRow {
  traitors: [number, number];
  target: number;
  answers: boolean[];
  probes: [number, boolean][];
  detected: number;
  named: number;
  why: string;
}

/** Values made with the `cryptography` package, OpenSSL and a hand calculation; see its "source". */
const fixture = JSON.parse(fixtureText) as {
  master: string;
  leaf_keys: Record<string, string>;
  probe_entry: { subscriber: number; iv: string; session_key: string; sealed: string; body_iv: string; body: string; message: string };
  target_limits: Record<string, [number, number]>;
  traces: TraceRow[];
};

const master = fromHex(fixture.master);
const scenarioOf = (low: number, high: number, target: number): Scenario => ({ master, low, high, target });

/** The worked solution's idea: follow the tracer's search and, on a detected probe b, act like #target. */
function likeTarget(low: number, high: number, target: number): boolean[] {
  const answers: boolean[] = [];
  let lo = 0;
  let hi = N;
  while (hi - lo > 1) {
    const b = (lo + hi) >> 1;
    const detected = low <= b && b < high;
    const decrypt = detected ? b < target : b < low;
    if (detected) answers.push(decrypt);
    if (decrypt) lo = b;
    else hi = b;
  }
  return answers;
}

type Facts = { subscribers: number; traitors: [number, number]; target: number };
const info = async (game: StudentGame<boolean[]>): Promise<Facts> => (await game.oracles.info(null)) as unknown as Facts;

async function play(game: StudentGame<boolean[]>, plan: (facts: Facts) => boolean[]) {
  return game.finish(game.parseResult(plan(await info(game))));
}

describe('Traitor Trace Challenge: frame an innocent subscriber', () => {
  it('pins the limits and discloses the traitors, the target and nothing else', async () => {
    expect([INFO_LIMIT, LOOK_LIMIT, MAX_ANSWERS]).toEqual([8, 17, 6]);
    const game = await createFrameInnocentChallenge({ scenario: scenarioOf(4, 13, 9) });
    expect(await game.oracles.info(null)).toEqual({ subscribers: 16, traitors: [4, 13], target: 9 });
    expect(await game.oracles.info([])).toEqual({ subscribers: 16, traitors: [4, 13], target: 9 });
  });

  it('derives the leaf keys and opens the probe entry made with OpenSSL and the cryptography package', async () => {
    for (const [subscriber, key] of Object.entries(fixture.leaf_keys)) {
      expect(toHex(await csNodeKey(master, 15 + Number(subscriber)))).toBe(key);
    }
    const entry = fixture.probe_entry;
    const leaf = fromHex(fixture.leaf_keys[String(entry.subscriber)]);
    const sessionKey = await aesGcmOpen(leaf, { iv: fromHex(entry.iv), ct: fromHex(entry.sealed) });
    expect(toHex(sessionKey!)).toBe(entry.session_key);
    const body = await aesGcmOpen(sessionKey!, { iv: fromHex(entry.body_iv), ct: fromHex(entry.body) });
    expect(utf8Decode(body!)).toBe(entry.message);
    // The lab's own probe uses the same leaf keys: #9 gets the real key at boundary 8, #4 a dud.
    const probe = await makeProbe(master, 8, 'x');
    const real = await aesGcmOpen(leaf, probe.bc.header[8].wrap);
    expect(await aesGcmOpen(real!, probe.bc.body)).not.toBeNull();
    const dud = await aesGcmOpen(fromHex(fixture.leaf_keys['4']), probe.bc.header[3].wrap);
    expect(dud).not.toBeNull();
    expect(await aesGcmOpen(dud!, probe.bc.body)).toBeNull();
  });

  it('runs the lab tracer to the hand-calculated probes and names', async () => {
    for (const row of fixture.traces) {
      const scenario = scenarioOf(row.traitors[0], row.traitors[1], row.target);
      const result = await evaluatePlan(row.answers, scenario, await buildBox(scenario));
      expect(result.steps.map((step) => [step.boundary, step.decrypted]), row.why).toEqual(row.probes);
      expect([result.named, result.detected], row.why).toEqual([row.named, row.detected]);
    }
  });

  it('keeps the traitors around the target so that every probe on the way to it is detected', () => {
    for (let target = 2; target <= 15; target += 1) {
      expect([lowerLimit(target), upperLimit(target)]).toEqual(fixture.target_limits[String(target)]);
    }
  });

  it('draws a new master key, target and traitors for every game, within the limits', () => {
    const seen = new Set<string>();
    const lows = new Map<number, Set<number>>();
    const highs = new Map<number, Set<number>>();
    const masters = new Set<string>();
    for (let draw = 0; draw < 3000; draw += 1) {
      const { master: key, low, high, target } = drawScenario();
      masters.add(toHex(key));
      seen.add(String(target));
      expect(1 <= low && low <= lowerLimit(target) && upperLimit(target) <= high && high <= N).toBe(true);
      if (!lows.has(target)) lows.set(target, new Set());
      if (!highs.has(target)) highs.set(target, new Set());
      lows.get(target)!.add(low);
      highs.get(target)!.add(high);
    }
    expect(masters.size).toBe(3000);
    expect(seen.size).toBe(14);
    for (let target = 2; target <= 15; target += 1) {
      expect(lows.get(target)!.size).toBe(lowerLimit(target));
      expect(highs.get(target)!.size).toBe(N + 1 - upperLimit(target));
    }
  });

  it('is won by acting like the target in fresh games, and lost by a box that answers every probe', async () => {
    for (let trial = 0; trial < 4; trial += 1) {
      const game = await createFrameInnocentChallenge();
      const facts = await info(game);
      const won = await play(game, ({ traitors, target }) => likeTarget(traitors[0], traitors[1], target));
      expect(won).toMatchObject({ won: true, title: 'The tracer named the innocent target' });
      expect(won.detail).toContain(`named #${facts.target}`);

      const control = await createFrameInnocentChallenge();
      const higher = (await info(control)).traitors[1];
      const lost = await play(control, ({ traitors, target }) => likeTarget(traitors[0], traitors[1], target).map(() => true));
      expect(lost).toMatchObject({ won: false, title: 'The tracer found one of your own key sets' });
      expect(lost.detail).toContain(`named #${higher}`);
    }
  });

  it('cannot be helped by any answers when the box holds one key set', async () => {
    // The lab's own lone box: with one entry there is nothing to compare, so no probe is detected.
    for (const subscriber of [4, 13]) {
      const ring = await buildUserKeyRing(master, subscriber - 1);
      let asked = 0;
      const trace = await traceTraitor(master, { rings: [ring] }, 'evasive', () => (asked += 1, 1));
      expect([trace.accused! + 1, asked]).toEqual([subscriber, 0]);
    }
  });

  it('wins only when the tracer names the target', async () => {
    const scenario = scenarioOf(4, 13, 9);
    const box = await buildBox(scenario);
    const outcome = async (answers: boolean[]) => {
      const { named, namedOwnKeySet, namedTarget, won } = await evaluatePlan(answers, scenario, box);
      return { named, namedOwnKeySet, namedTarget, won };
    };
    expect(await outcome(likeTarget(4, 13, 9))).toEqual({ named: 9, namedOwnKeySet: false, namedTarget: true, won: true });
    // Another innocent subscriber is not enough, and neither is one of the box's own key sets.
    expect(await outcome(likeTarget(4, 13, 11))).toEqual({ named: 11, namedOwnKeySet: false, namedTarget: false, won: false });
    expect(await outcome([])).toEqual({ named: 13, namedOwnKeySet: true, namedTarget: false, won: false });
    expect(await outcome([false, false, false, false])).toEqual({ named: 4, namedOwnKeySet: true, namedTarget: false, won: false });
  });

  it('names the first thing that went wrong in plain words', async () => {
    const scenario = scenarioOf(4, 13, 9);
    const box = await buildBox(scenario);
    const explain = async (answers: boolean[]): Promise<string> => {
      const { title, detail } = explainPlan(await evaluatePlan(answers, scenario, box), scenario);
      return `${title}: ${detail}`;
    };
    expect(await explain([...likeTarget(4, 13, 9), true, true])).toBe(
      'The tracer named the innocent target: The tracer named #9, whose keys are not in your box. Your box detected 4 of the 6 probes and answered 4 of them from your list. After #9 was revoked, 2 of the 2 key sets in your box still opened the next broadcast.',
    );
    expect(await explain([true])).toBe(
      'The tracer found one of your own key sets: It named #13, and the keys of #13 are in your box. The tracer worked as designed.',
    );
    expect(await explain([false, false, false, false])).toContain('It named #4, and the keys of #4 are in your box.');
    expect(await explain(likeTarget(4, 13, 7))).toBe(
      'The tracer named the wrong innocent subscriber: It named #7, whose keys are not in your box. This game asks you to make it name #9.',
    );
  });

  it('shows through the box’s eyes which probes it detects', async () => {
    const scenario = scenarioOf(4, 13, 9);
    const box = await buildBox(scenario);
    for (const boundary of [0, 3, 4, 8, 12, 13, 16]) {
      expect(await lookAtProbe(scenario, box, boundary)).toEqual({
        probe: boundary,
        lower: boundary < 4 ? 'opens' : 'dud',
        higher: boundary < 13 ? 'opens' : 'dud',
        detected: 4 <= boundary && boundary < 13,
      });
    }
  });

  it('stops the game on a wrong return type, a wrong argument or too many calls', async () => {
    expect(readAnswers([true, false])).toEqual([true, false]);
    expect(readAnswers([])).toEqual([]);
    expect(readAnswers(Array(MAX_ANSWERS).fill(false))).toHaveLength(6);
    expect(() => readAnswers(new Uint8Array(2))).toThrow(/^build_input\(oracle\) returned bytes\. Return a list/);
    for (const wrong of [null, 'TFTF', 7, { answers: [true] }]) {
      expect(() => readAnswers(wrong)).toThrow(/must return a list of True and False values/);
    }
    expect(() => readAnswers(Array(7).fill(true))).toThrow('Your list has 7 answers. The tracer sends at most 6 probes, so return at most 6 answers.');
    expect(() => readAnswers([true, 1])).toThrow('Answer number 2 is the number 1, not True or False.');
    expect(() => readAnswers(['True'])).toThrow('Answer number 1 is text, not True or False.');

    const scenario = scenarioOf(4, 13, 9);
    const game = await createFrameInnocentChallenge({ scenario });
    await expect(game.oracles.info('please')).rejects.toThrow(/nothing between the parentheses/);
    await expect(game.oracles.info(null)).rejects.toThrow(/ended/);
    for (const [wrong, says] of [[17, 'the number 17'], [-1, 'the number -1'], [2.5, 'the number 2.5'], [true, 'True'], ['8', 'text'], [[8], 'a list'], [[], 'nothing']] as const) {
      const fresh = await createFrameInnocentChallenge({ scenario });
      await expect(fresh.oracles.look(wrong)).rejects.toThrow(`oracle.look(b) takes one whole number b from 0 to 16, but it received ${says}.`);
    }

    const busy = await createFrameInnocentChallenge({ scenario });
    for (let call = 0; call < INFO_LIMIT; call += 1) await busy.oracles.info(null);
    await expect(busy.oracles.info(null)).rejects.toThrow(/at most 8 calls/);
    const looking = await createFrameInnocentChallenge({ scenario });
    for (let boundary = 0; boundary <= N; boundary += 1) await looking.oracles.look(boundary);
    await expect(looking.oracles.look(8)).rejects.toThrow(/allows 17 oracle calls/);
  });

  it('records the probes, the answers and the result of the game', async () => {
    const game = await createFrameInnocentChallenge({ scenario: scenarioOf(4, 13, 9) });
    await game.oracles.look(8);
    const outcome = await game.finish(game.parseResult([true, false, false, false, true]));
    expect(outcome.record).toEqual({
      exercise: 'frame-innocent',
      traitors: [4, 13],
      target: 9,
      answers: [true, false, false, false, true],
      probes: [[0, true], [16, false], [8, true], [12, false], [10, false], [9, false]]
        .map(([boundary, decrypted]) => ({ boundary, decrypted })),
      detected_probes: 4,
      answers_used: 4,
      named: 9,
      named_own_key_set: false,
      named_target: true,
      key_sets_still_working_after_revocation: 2,
    });
    expect(outcome.queries).toEqual([{ method: 'look', input: '8', output: 'probe: 8 ; lower: dud ; higher: opens ; detected: true' }]);
    const lost = await createFrameInnocentChallenge({ scenario: scenarioOf(4, 13, 9) });
    const record = (await lost.finish(lost.parseResult([]))).record as Record<string, unknown>;
    expect(record).toMatchObject({ named: 13, named_own_key_set: true, detected_probes: 2, answers_used: 0, key_sets_still_working_after_revocation: 1 });
  });
});
