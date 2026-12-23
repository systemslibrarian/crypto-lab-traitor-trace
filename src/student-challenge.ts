import { addNativeKitNotice } from './native-kit-notice';
import stylesheet from 'crypto-lab-hidden-bit/experiments/style.css?inline';
import {
  mountStudentWorkspace,
  type StudentExercise,
  type StudentWorkspace,
} from 'crypto-lab-hidden-bit/experiments';

import solution from '../python/solutions/frame_innocent.py?raw';
import starter from '../python/starters/frame_innocent.py?raw';
import { isChallengeLink } from './challenge-link';
import { INFO_LIMIT, LOOK_LIMIT, MAX_ANSWERS, createFrameInnocentChallenge } from './challenge/frame-innocent';

/** The shared panel can also run JavaScript. This lab offers Python only, so this is never shown. */
const UNUSED_JAVASCRIPT = 'async function attack() { return []; }';

const SUCCESS =
  'Success is the share of fresh games you won. A game counts as won only when the lab’s tracer names the target, an innocent subscriber whose keys are not in your box. The result is about this lab’s simple tracer, which sends one probe per boundary, and its 16 invented subscribers. It says nothing about a real broadcast system or about the full tracing procedure of Naor, Naor and Lotspiech.';

const INPUT_HINT = `Return a list of at most ${MAX_ANSWERS} values, each True or False: one answer for each probe that your box detects, in the order in which the tracer sends them. True means decrypt, False means stay silent. When the list runs out, the box decrypts.`;

const API_HINT = `def build_input(oracle) -> list[bool]. oracle.info() returns a dictionary with "subscribers" (16), "traitors" (the numbers of the two subscribers whose keys are in your box, the lower one first) and "target" (the innocent subscriber that the tracer should name). oracle.look(b), for a whole number b from 0 to 16, returns what your box sees on probe b: a dictionary with "probe", "lower" and "higher" ("opens" or "dud", for the entry of each traitor) and "detected" (True when the two entries disagree).`;

/** The shared quick reference says that build_input() returns bytes. Here it returns a list. */
const QUICK_REFERENCE =
  'In this lab, <code>build_input(oracle)</code> returns a list of <code>True</code> and <code>False</code> values, for example <code>return [True, False, False, True]</code>. <code>answers.append(x)</code> adds one value at the end of the list <code>answers</code>.';

const READING = [
  {
    href: 'https://doi.org/10.1007/3-540-44647-8_3',
    label: 'Naor, Naor and Lotspiech (2001): Revocation and Tracing Schemes for Stateless Receivers',
  },
];

export const frameInnocent: StudentExercise<boolean[]> = {
  id: 'frame-innocent',
  label: 'Make the tracer name the innocent target',
  description:
    'Your pirate box holds the keys of two traitors. On a probe where its two entries disagree, the box knows that it is being probed, and it may decrypt or stay silent. Choose those answers so that the tracer names an innocent subscriber: the target.',
  inputHint: INPUT_HINT,
  apiHint: API_HINT,
  metric: { kind: 'build', explanation: SUCCESS },
  card: {
    construction:
      'Sixteen subscribers, #1 to #16, each with a personal key. Probe b gives subscribers #1 to #b a dud key and all others the real key, so subscriber #s can read probe b exactly when b < s. The tracer sends probe 0 and probe 16. Then it searches: it starts with lo = 0 and hi = 16, sends probe b = (lo + hi) // 2, sets lo = b when the box decrypts and hi = b when the box stays silent, and stops when hi − lo is 1. It names subscriber #(lo + 1).',
    game:
      'Your box holds the keys of the two traitors. When both keys open the payload (the encrypted message), it decrypts. When neither does, it stays silent. When one key opens the payload and the other is a dud, the box knows that this is a probe, and it takes the next answer from your list. Make the tracer name the target.',
    budget: `Reading the facts is free, up to ${INFO_LIMIT} times. You may look at up to ${LOOK_LIMIT} probes through your box’s eyes, and looking does not change the trace. The tracer runs once. You return one list per game.`,
    predict:
      'Before you run anything, write down how often the starter’s empty list wins, and how often a list of four random answers would win.',
    notes: [
      'This tracer is the lab’s simple one: one probe per boundary and one binary search. The procedure of Naor, Naor and Lotspiech repeats its probes and works with decryption probabilities. This game does not test that procedure.',
    ],
    links: READING,
  },
  starter: UNUSED_JAVASCRIPT,
  python: { starter, apiHint: API_HINT },
  worked: {
    source: UNUSED_JAVASCRIPT,
    pythonSource: solution,
    title: 'Answer every detected probe as the target would',
    prediction: 'Every fresh game is won: 100% success.',
    explanation:
      'The tracer assumes that the box goes silent at one boundary, like a box with one key set. Subscriber #target reads probe b exactly when b < target. The program follows the tracer’s public search and gives that answer on every probe that the box detects. On the other probes both keys agree, and they also agree with #target, because one traitor has a lower and the other a higher number than the target. So the search ends at #target, whose keys are not in the box. A box with only one key set has nothing to compare, cannot tell a probe from a broadcast, and is traced to its own key set. Your box also needs a memory: it counts the probes that it has detected, so that it knows which answer comes next. Exhibit 4 describes the full procedure of Naor, Naor and Lotspiech: it repeats its probes, estimates how often the box decrypts, and assumes a box that can be reset. This game does not test that procedure. A trace names a credential in any case. It cannot show who copied a key or who used it.',
  },
  createGame: () => createFrameInnocentChallenge(),
};

function mountTraitorTraceChallenge(panel: HTMLElement): StudentWorkspace {
  const style = document.createElement('style');
  style.textContent = stylesheet;
  document.head.append(style);
  panel.classList.add('student-workspace');
  return mountStudentWorkspace(panel, {
    exercises: [frameInnocent],
    kind: 'Build',
    level: 'Advanced',
    heading: 'Challenge',
    kicker: 'STUDENT-WRITTEN PYTHON',
    goal: 'Make the lab’s tracer name an innocent subscriber, with a pirate box that holds the keys of two traitors.',
    intro:
      'In Exhibit 4, a box with two key sets answers some probes with a coin flip, and sometimes the tracer then names an innocent subscriber. Here you choose those answers yourself, in Python, and measure how often they work. Every game chooses the innocent subscriber that the tracer should name: the target. This shows a limit of the lab’s simple tracer, not of every tracing method.',
    rules:
      'Every game makes a new master key and new keys for all 16 subscribers. It picks a new target from #2 to #15 and two new traitors, one with a lower and one with a higher number than the target. Your box holds the keys of the two traitors. The tracer runs once against your box, and you win the game when it names the target. An exception, a wrong return type or a timeout stops the run as an error. It is never counted as a win.',
    runtimeHint:
      'Every game starts your program again from the beginning, with new keys, a new target and new traitors. Your Python runs inside this page, in a separate worker. A program that needs more than 4 seconds is stopped, and the next run starts clean.',
    traceHint:
      'This shows each call that your program made in the last game and what came back. The master key and the keys inside the probes are never shown to your program.',
    languages: ['python'],
    classroom: {
      title: 'A classroom experiment',
      steps: [
        'Write down how often you expect the starter to win, and how often four random answers would win.',
        'Run the starter. Read which subscriber the tracer named and explain why it is one of your traitors.',
        'Call oracle.look(b) for every b from 0 to 16 and write down which probes your box detects.',
        'Write the attack, then compare your measured success with your prediction.',
        'Explain why a box with the keys of only one subscriber cannot do this.',
      ],
      handIn:
        'Hand in your program, the exported results and two sentences: why the tracer names the target, and why a trace alone cannot show who used a key.',
    },
    defaultTrials: 10,
    maxTrials: 20,
    pythonKit: { href: 'traitor-trace-python-kit.zip', label: 'Download the Python kit' },
    exportFilename: 'traitor-trace-challenge.json',
    onMount: (mounted) => {
      addNativeKitNotice(mounted);
      for (const item of mounted.querySelectorAll('#student-python-reference li')) {
        const text = item.textContent ?? '';
        if (text.includes('serialized bytes')) item.innerHTML = QUICK_REFERENCE;
        else if (text.includes('byte format on the card')) item.remove();
      }
    },
  });
}

let workspace: StudentWorkspace | undefined;

/** Mount the panel once. For a Challenge link, also scroll to it, now that it has its height. */
export function openChallenge(section: HTMLElement): void {
  workspace ??= mountTraitorTraceChallenge(section);
  if (!isChallengeLink()) return;
  if (!location.hash.startsWith('#share=')) history.replaceState(null, '', '#challenge');
  section.scrollIntoView();
}
