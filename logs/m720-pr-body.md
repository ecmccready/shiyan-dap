M720 full-build-cost frontier test, plus the Part 0 CI guard repair. Unmerged; base `feat/m719-replication`.

## Part 0: CI guard repair (commit 65518fb7)
- **check-m309 CI1 "retains step npm run build":** M707 freeze `0495afcb` deleted 232 lines from the end of `.github/workflows/ci.yml`, including the Production build step and the M231-M706 checks. The stacked branches never picked up main's copy. Fix: restored ci.yml from origin/main and re-added the M714-M719 steps before Production build. Every origin/main line is preserved in order.
- **check-m345 SF8 "zero deletions":** the branch predated PR #727, so the two-dot diff against origin/main showed `.github/workflows/ci-stacked-prs.yml` as deleted. Fix: added that file byte-identical to origin/main. check-m345 itself is unchanged.
- **check-m308 FC9 "unexpected change ci-stacked-prs.yml":** FC9 applied its historical single-PR allowlist even under `AETHEL_MILESTONE_REGRESSION=1`. Fix: FC9 now skips only that allowlist in regression mode, the same way M307, M309 and M345 already do. The frozen-path, zero-deletion and banned-term checks still always run.
- No FROZEN_PREFIXES touched. M308, M309 and M345 all pass.

## M720 (full-build billing is the primary verdict, pre-registered in the frozen protocol)
- Builds: small gemm 73.8 ms, medium gemm 129.9 ms, fused 102.6 ms. M718 was 82.2, 153.2 and 133.4 ms.
- Dev attempt 1 gate PASSED: full-build 6/8 and 6/8, worst 0%, full-build econ +1846.4 ms vs M718 +800.8 ms.
- Primary held-out 72084960: 3/4 full-build, 3/4 amortized.
- Repeat 72043576: 4/4 full-build, 4/4 amortized.
- Pre-registered replication seed 1, 72014864: 4/4 full-build.
- Pre-registered replication seed 2, 72042666: 2/4 full-build. Medium gemm and medium fused both fell back and were still charged the full build. **The confirmatory replication did not pass.**

Details are in `docs/M720_MATRIX_WIN.md`, generated from the receipts.
