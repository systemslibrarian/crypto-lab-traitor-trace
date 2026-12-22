# Traitor Trace: make the tracer name an innocent subscriber.
#
# Your pirate box holds the keys of two traitors. The tracer sends probes and watches
# when the box goes silent. Probe b gives subscribers #1 to #b a dud key, so subscriber
# #s can read probe b exactly when b < s. The tracer sends probe 0 and probe 16, then:
#
#     lo, hi = 0, 16
#     while hi - lo > 1:
#         b = (lo + hi) // 2
#         if the box decrypts probe b: lo = b
#         else: hi = b
#
# and it names subscriber #(lo + 1).
#
# On some probes the two entries of your box disagree: one key opens the payload and
# the other is a dud. Only on those probes can your box choose. It answers them from
# the list that you return, in order: True means decrypt, False means stay silent.
# Every other probe it answers by itself. When your list runs out, it decrypts.


def build_input(oracle) -> list[bool]:
    facts = oracle.info()
    low, high = facts["traitors"]  # the two subscribers whose keys are in your box
    target = facts["target"]  # the innocent subscriber that the tracer should name
    print(f"keys of #{low} and #{high} in the box, target #{target}")

    # What your box sees on one probe. Try other numbers from 0 to 16.
    print(oracle.look(8))

    answers = []
    # TODO: put one True or False in `answers` for each probe that your box detects,
    # in the order in which the tracer sends them.
    return answers
