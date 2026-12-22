/**
 * Challenge game: a pirate box that holds the key sets of two traitors answers the lab's
 * tracer so that the tracer names an innocent subscriber chosen by the game.
 *
 * Every game makes a new master key, so every key ring, every leaf key and every probe is new,
 * and it draws a new target and two new traitors. The box holds the two traitors' real key
 * rings. The student's program returns the box's answers to the probes it detects. The lab's
 * own `traceTraitor` then runs once with the lab's `evasive` strategy: the lab's
 * `pirateDecode` asks its coin only on a probe where the box's two entries disagree, and here
 * the coin reads the student's list. Nothing in this file re-implements the probes, the box
 * or the tracer.
 *
 * Subscribers are numbered #1 to #16, as on the page. The lab's core counts from 0.
 */

import {
  createBudgetedGame,
  type KitJudgement,
  type StudentGame,
  type WireValue,
} from 'crypto-lab-hidden-bit/experiments';

import { buildUserKeyRing, encryptBroadcast } from '../core/broadcast';
import { randomBytes } from '../core/bytes';
import {
  decoderOpens,
  makeProbe,
  pirateDecode,
  traceTraitor,
  type PirateDecoder,
  type TraceStep,
} from '../core/trace';
import { N } from '../core/tree';
import { uniformBelow } from '../core/uniform';

/** `oracle.info()` is free and returns the same facts every time within one game. */
export const INFO_LIMIT = 8;
/** `oracle.look(b)` is counted: one look at each probe boundary 0 to 16. */
export const LOOK_LIMIT = N + 1;
/** The tracer sends at most 6 probes: 0, 16 and four steps of the search. */
export const MAX_ANSWERS = 6;

/** One game's private values. Subscriber numbers are #1 to #16. */
export interface Scenario {
  readonly master: Uint8Array;
  /** The traitor with the lower number. */
  readonly low: number;
  /** The traitor with the higher number. */
  readonly high: number;
  /** The innocent subscriber that the tracer should name: low < target < high. */
  readonly target: number;
}

const largestPowerOfTwoUpTo = (n: number): number => 1 << (31 - Math.clz32(n));

/**
 * The lower traitor is one of #1 to #lowerLimit(t), and the higher one is one of
 * #upperLimit(t) to #16. With these limits every probe that the tracer sends on its way to
 * the target lies between the two traitors, so the box detects each of them.
 */
export const lowerLimit = (target: number): number => largestPowerOfTwoUpTo(target - 1);
export const upperLimit = (target: number): number => N + 1 - largestPowerOfTwoUpTo(N - target);

/** A new master key, a new target (#2 to #15) and two new traitors around it. */
export function drawScenario(): Scenario {
  const target = 2 + uniformBelow(N - 2);
  const low = 1 + uniformBelow(lowerLimit(target));
  const high = upperLimit(target) + uniformBelow(N + 1 - upperLimit(target));
  return { master: randomBytes(32), low, high, target };
}

/** The pirate box: the real key rings of both traitors, lower one first. */
export async function buildBox(scenario: Scenario): Promise<PirateDecoder> {
  return {
    rings: [
      await buildUserKeyRing(scenario.master, scenario.low - 1),
      await buildUserKeyRing(scenario.master, scenario.high - 1),
    ],
  };
}

/** What the box sees on one probe: does each of its two entries open the payload? */
export async function lookAtProbe(
  scenario: Scenario,
  box: PirateDecoder,
  boundary: number,
): Promise<{ probe: number; lower: string; higher: string; detected: boolean }> {
  const probe = await makeProbe(scenario.master, boundary, `probe boundary=${boundary}`);
  const seen = await pirateDecode(box, probe.bc, 'greedy', () => 0);
  const [lower, higher] = seen.outcomes.map((outcome) => (outcome.opened ? 'opens' : 'dud'));
  return { probe: boundary, lower, higher, detected: seen.detected };
}

export interface FrameEvaluation {
  /** The subscriber that the tracer named, #1 to #16. */
  readonly named: number;
  /** The tracer named #low or #high, whose keys are in the box. */
  readonly namedOwnKeySet: boolean;
  /** The tracer named the game's target. This is the win. */
  readonly namedTarget: boolean;
  readonly won: boolean;
  /** Probes on which the box's two entries disagreed. */
  readonly detected: number;
  /** Detected probes that were answered from the student's list. */
  readonly answersUsed: number;
  readonly steps: readonly TraceStep[];
  /** How many of the box's two key sets still open the next broadcast once the named credential is revoked. */
  readonly keySetsStillWorking: number;
}

/** Run the lab's tracer once against the box and state the result. */
export async function evaluatePlan(
  answers: readonly boolean[],
  scenario: Scenario,
  box: PirateDecoder,
): Promise<FrameEvaluation> {
  let detected = 0;
  // The lab's evasive box decrypts when its coin is below 0.5 and stays silent otherwise.
  // When the list has run out, the box decrypts, like an ordinary pirate box.
  const coin = (): number => {
    const decrypt = detected < answers.length ? answers[detected] : true;
    detected += 1;
    return decrypt ? 0 : 1;
  };
  const trace = await traceTraitor(scenario.master, box, 'evasive', coin);
  if (trace.accused === null) {
    throw new Error('The tracer stopped after its first probe, which a box with two key sets never causes.');
  }
  const named = trace.accused + 1;
  const namedOwnKeySet = named === scenario.low || named === scenario.high;
  const namedTarget = named === scenario.target;
  // What the center does next: revoke the named credential and broadcast again.
  const { bc } = await encryptBroadcast(scenario.master, 'sd', new Set([trace.accused]), 'the next broadcast');
  let keySetsStillWorking = 0;
  for (const ring of box.rings) {
    if ((await decoderOpens({ rings: [ring] }, bc)) !== null) keySetsStillWorking += 1;
  }
  return {
    named,
    namedOwnKeySet,
    namedTarget,
    won: namedTarget,
    detected,
    answersUsed: Math.min(detected, answers.length),
    steps: trace.steps,
    keySetsStillWorking,
  };
}

/** Say what happened in plain words, naming the first thing that went wrong. */
export function explainPlan(
  result: FrameEvaluation,
  scenario: Scenario,
): { readonly title: string; readonly detail: string } {
  const { named } = result;
  if (result.won) {
    return {
      title: 'The tracer named the innocent target',
      detail: `The tracer named #${named}, whose keys are not in your box. Your box detected ${result.detected} of the ${result.steps.length} probes and answered ${result.answersUsed} of them from your list. After #${named} was revoked, ${result.keySetsStillWorking} of the 2 key sets in your box still opened the next broadcast.`,
    };
  }
  if (result.namedOwnKeySet) {
    return {
      title: 'The tracer found one of your own key sets',
      detail: `It named #${named}, and the keys of #${named} are in your box. The tracer worked as designed.`,
    };
  }
  return {
    title: 'The tracer named the wrong innocent subscriber',
    detail: `It named #${named}, whose keys are not in your box. This game asks you to make it name #${scenario.target}.`,
  };
}

const describe = (value: unknown): string => {
  if (value === null || value === undefined) return 'None';
  if (typeof value === 'boolean') return value ? 'True' : 'False';
  if (value instanceof Uint8Array) return 'bytes';
  if (typeof value === 'string') return 'text';
  if (typeof value === 'number') return `the number ${value}`;
  if (Array.isArray(value)) return value.length === 0 ? 'nothing' : 'a list';
  return typeof value === 'object' ? 'a dictionary' : typeof value;
};

/** The returned answers: a list of at most 6 values, each True or False. */
export function readAnswers(raw: unknown): boolean[] {
  if (raw instanceof Uint8Array) {
    throw new Error('build_input(oracle) returned bytes. Return a list of True and False values instead, for example [True, False].');
  }
  if (!Array.isArray(raw)) {
    throw new Error(`build_input(oracle) must return a list of True and False values, one for each probe that your box detects, but it returned ${describe(raw)}.`);
  }
  if (raw.length > MAX_ANSWERS) {
    throw new Error(`Your list has ${raw.length} answers. The tracer sends at most ${MAX_ANSWERS} probes, so return at most ${MAX_ANSWERS} answers.`);
  }
  raw.forEach((answer, index) => {
    if (typeof answer !== 'boolean') {
      throw new Error(`Answer number ${index + 1} is ${describe(answer)}, not True or False. Use True to decrypt and False to stay silent.`);
    }
  });
  return [...raw] as boolean[];
}

/** `oracle.look(b)` takes one whole number from 0 to 16. */
function readBoundary(raw: unknown): number {
  if (typeof raw !== 'number' || !Number.isInteger(raw) || raw < 0 || raw > N) {
    throw new Error(`oracle.look(b) takes one whole number b from 0 to ${N}, but it received ${describe(raw)}.`);
  }
  return raw;
}

export interface FrameInnocentOptions {
  /** Fixed values for tests. Real games always draw new ones. */
  readonly scenario?: Scenario;
}

/** One fresh game for the browser Challenge. */
export async function createFrameInnocentChallenge(
  options: FrameInnocentOptions = {},
): Promise<StudentGame<boolean[]>> {
  const scenario = options.scenario ?? drawScenario();
  const box = await buildBox(scenario);
  const facts: WireValue = { subscribers: N, traitors: [scenario.low, scenario.high], target: scenario.target };

  return createBudgetedGame<boolean[]>({
    budget: LOOK_LIMIT,
    publicLimit: INFO_LIMIT,
    methods: {
      info: {
        counted: false,
        run(argument: unknown): WireValue {
          const empty = argument === null || argument === undefined || (Array.isArray(argument) && argument.length === 0);
          if (!empty) throw new Error('Call oracle.info() with nothing between the parentheses.');
          return facts;
        },
      },
      look: {
        counted: true,
        run: (argument: unknown) => lookAtProbe(scenario, box, readBoundary(argument)),
      },
    },
    parseResult: readAnswers,
    async judge(answers: boolean[]): Promise<KitJudgement> {
      const result = await evaluatePlan(answers, scenario, box);
      return {
        won: result.won,
        ...explainPlan(result, scenario),
        record: {
          exercise: 'frame-innocent',
          traitors: [scenario.low, scenario.high],
          target: scenario.target,
          answers: [...answers],
          probes: result.steps.map((step) => ({ boundary: step.boundary, decrypted: step.decrypted })),
          detected_probes: result.detected,
          answers_used: result.answersUsed,
          named: result.named,
          named_own_key_set: result.namedOwnKeySet,
          named_target: result.namedTarget,
          key_sets_still_working_after_revocation: result.keySetsStillWorking,
        },
      };
    },
  });
}
