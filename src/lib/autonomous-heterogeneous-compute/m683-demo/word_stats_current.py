# Demo program 1, current version: word statistics with plain Python lists and dicts.
import sys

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
    counts = {}
    for w in words:
        counts[w] = counts.get(w, 0) + 1
    ordered = sorted(words)
    distinct_sorted = sorted(counts.keys())
    checksum = 0
    for i, w in enumerate(ordered):
        checksum = (checksum + (i + 1) * len(w) * counts[w]) % 1000000007
    top = sorted(counts.items(), key=lambda kv: (-kv[1], kv[0]))[:5]
    print("words=%d distinct=%d checksum=%d top=%s" % (len(words), len(distinct_sorted), checksum,
          ",".join("%s:%d" % kv for kv in top)))

if __name__ == "__main__":
    main()
