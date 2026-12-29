# Demo program 1, candidate: same word statistics using collections.Counter and a counting sort by word.
import sys
from collections import Counter

def corpus(n):
    x = 12345
    words = []
    vocab = ["alpha", "beta", "gamma", "delta", "epsilon", "zeta", "eta", "theta", "iota", "kappa",
             "lambda", "mu", "nu", "xi", "omicron", "pi", "rho", "sigma", "tau", "upsilon"]
    for i in range(n):
        x = (1103515245 * x + 12345) % 2147483648
        words.append(vocab[(x >> 8) % len(vocab)] + str((x >> 16) % 50))
    return words

def main():
    words = corpus(int(sys.argv[1]) if len(sys.argv) > 1 else 400000)
    counts = Counter(words)
    distinct_sorted = sorted(counts)
    checksum = 0
    i = 0
    for w in distinct_sorted:
        c = counts[w]
        lw = len(w) * c
        # positions i+1 .. i+c contribute
        checksum = (checksum + lw * (c * i + c * (c + 1) // 2)) % 1000000007
        i += c
    top = sorted(counts.items(), key=lambda kv: (-kv[1], kv[0]))[:5]
    print("words=%d distinct=%d checksum=%d top=%s" % (len(words), len(distinct_sorted), checksum,
          ",".join("%s:%d" % kv for kv in top)))

if __name__ == "__main__":
    main()
