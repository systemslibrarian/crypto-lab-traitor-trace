# Traitor Trace Python kit

This kit plays the same game as the
[Challenge on the page](https://systemslibrarian.github.io/crypto-lab-traitor-trace/#challenge),
on your own computer. You need Python 3.10 or newer. There is nothing to install.

Run only your own or trusted Python files. The native runner executes the selected file with your
local account’s permissions, including access to files and the network available to that account.

## Start here

1. Open `starters/frame_innocent.py` and read it. It prints the facts of the game and what
   your box sees on one probe.
2. Run it. It returns an empty list, so the tracer finds one of your own key sets and it wins
   no games yet.

   ```sh
   python3 run_game.py starters/frame_innocent.py
   ```

3. Change the program until it wins.

On Windows, type `py` instead of `python3`.

## The exercise

There are 16 subscribers, #1 to #16, and each one has a personal key. Your pirate box holds the
keys of two of them, the traitors. The tracer does not know whose keys are inside. It sends
probes and watches when the box goes silent.

- **A probe.** Probe b gives subscribers #1 to #b a dud key and all others the real key.
  So subscriber #s can read probe b exactly when b < s.
- **The tracer.** It sends probe 0 and probe 16. Then it searches:

  ```text
  lo, hi = 0, 16
  while hi - lo > 1:
      b = (lo + hi) // 2
      if the box decrypts probe b: lo = b
      else: hi = b
  ```

  and it names subscriber #(lo + 1). It sends 6 probes in all.
- **Your box.** On some probes its two entries disagree: the key of one traitor opens the
  payload (the encrypted message) and the key of the other is a dud. That never happens in an
  ordinary broadcast, so the box knows that it is being probed. Only on those probes can it
  choose. It takes its answers from the list that your program returns, in order: `True` means
  decrypt, `False` means stay silent. Every other probe it answers by itself: it decrypts when
  both keys open the payload and stays silent when neither does. When your list runs out, it
  decrypts.

| Your program receives | It must return |
| --- | --- |
| `oracle.info()`: `{"subscribers": 16, "traitors": [low, high], "target": t}` | a list of at most 6 values, each `True` or `False` |
| `oracle.look(b)`: what your box sees on probe b | |

`oracle.look(b)` takes a whole number from 0 to 16 and returns a dictionary such as
`{"probe": 8, "lower": "dud", "higher": "opens", "detected": True}`. `"lower"` is the entry of
the traitor with the lower number, `"higher"` the other one. `"detected"` is `True` when the two
entries disagree. Looking does not change the trace.

Every game makes a new master key and new keys for everyone. It picks a new target from #2 to
#15 and two new traitors, one with a lower and one with a higher number than the target. You
win a game when the tracer names the target. A list that makes it name one of your traitors,
or another innocent subscriber, loses.

You may call `oracle.info()` up to 8 times and `oracle.look(b)` up to 17 times per game. A
wrong argument, a call too many, a list with more than 6 answers or an answer that is not
`True` or `False` stops the run as an error. It never counts as a win.

`run_game.py` prints what happened in each game, then your success rate with a 95% interval.
Add `--trials 20` to play more games.

Your program runs in a separate Python process. The runner keeps the game state and exposes the
oracle methods through the classroom interface. The file you select still runs with your local
account’s permissions, including its access to files and the network. Run only your own or
trusted Python files.

Your program may use 4 seconds for each game. An error, a broken rule or more time than that ends
the whole run. Stopped games are excluded from the win and loss counts.

## What is in the kit

- `starters/`: the program for you to finish.
- `solutions/`: one worked answer. Try it yourself first.
- `oracle.py`: the probes, the box, the tracer and the rules of the game.
- `run_game.py`: plays the games and counts the wins.
- `labkit/separate_process.py`: runs your program in its own process.
- `labkit/`: AES-256-GCM in plain Python and small helper functions. You do not need to read it.
- `tests/` and `fixtures/`: checks for the kit itself. Run them with
  `python3 -m unittest discover -s tests`.

After the trace, the game revokes the subscriber that the tracer named and makes one more
broadcast. On the page that broadcast uses the lab's subset-difference cover. Here it has one
entry for every subscriber who is not revoked. Both give the same answer about your box.

This tracer is the lab's simple one: one probe per boundary and one binary search. The
tracing procedure of Naor, Naor and Lotspiech repeats its probes and works with decryption
probabilities, so this game does not show that their procedure fails. A trace names a
credential. It cannot say who copied it or who used it.
