# Traitor Trace: make the tracer name an innocent subscriber.
#
# The tracer assumes that a box goes silent at one boundary, like a box with one key set.
# Subscriber #target can read probe b exactly when b < target. If the box answers every
# probe that way, the search ends at #target, although the keys of #target are not in it.
# The box can do this because it notices the probes where it has a choice, and because
# the tracer's search is public, so the box knows the order of the probes.


def build_input(oracle) -> list[bool]:
    facts = oracle.info()
    low, high = facts["traitors"]
    target = facts["target"]

    answers = []
    lo, hi = 0, facts["subscribers"]  # follow the tracer's own search
    while hi - lo > 1:
        b = (lo + hi) // 2  # the tracer's next probe
        detected = low <= b < high  # #low gets a dud key, #high the real key
        if detected:
            decrypt = b < target  # answer as subscriber #target would
            answers.append(decrypt)
        else:
            decrypt = b < low  # both entries agree: the box has no choice here
        if decrypt:
            lo = b
        else:
            hi = b
    # Probe 0 and probe 16 are never detected: there both entries agree.
    return answers
