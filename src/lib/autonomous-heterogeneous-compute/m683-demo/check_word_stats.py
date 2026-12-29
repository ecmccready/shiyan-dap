# Demo program 1 answer check: recompute the expected answer independently and compare.
import sys
sys.path.insert(0, __import__("os").path.dirname(__file__))
from word_stats_current import corpus

def expected(n):
    words = corpus(n)
    counts = {}
    for w in words:
        counts[w] = counts.get(w, 0) + 1
    ordered = sorted(words)
    checksum = 0
    for i, w in enumerate(ordered):
        checksum = (checksum + (i + 1) * len(w) * counts[w]) % 1000000007
    top = sorted(counts.items(), key=lambda kv: (-kv[1], kv[0]))[:5]
    return "words=%d distinct=%d checksum=%d top=%s" % (len(words), len(counts), checksum, ",".join("%s:%d" % kv for kv in top))

n = int(sys.argv[1]) if len(sys.argv) > 1 else 400000
out = sys.stdin.read().strip()
sys.exit(0 if out == expected(n) else 1)
