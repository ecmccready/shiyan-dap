import {
  buildM722Evidence,
  M722_GITHUB,
  M722_SAVINGS_COLUMN,
  type EvidencePart,
} from "@/lib/published-evidence/m722-verified-evidence";

function Parts({ parts, revision }: { parts: EvidencePart[]; revision: string }) {
  return (
    <>
      {parts.map((part, i) => {
        if (typeof part === "string") return <span key={i}>{part}</span>;
        const href = part.path
          ? M722_GITHUB + "/blob/" + revision + "/" + part.path
          : part.commit
            ? M722_GITHUB + "/commit/" + part.commit
            : null;
        const content = part.code ? <code>{part.text}</code> : part.text;
        return href ? (
          <a
            key={i}
            href={href}
            target="_blank"
            rel="noreferrer"
            className="text-[#2dd4bf] underline underline-offset-4 hover:text-[#5eead4]"
          >
            {content}
          </a>
        ) : (
          <span key={i}>{content}</span>
        );
      })}
    </>
  );
}

export function M722VerifiedEvidenceCard() {
  const evidence = buildM722Evidence();
  // Main contains these receipts once the stacked evidence change is merged.
  const revision = "main";
  const linkClass = "text-[#2dd4bf] underline underline-offset-4 hover:text-[#5eead4]";

  return (
    <section
      id="m722-verified-evidence"
      aria-labelledby="m722-verified-evidence-heading"
      className="scroll-mt-8 space-y-4 rounded-2xl border border-white/[0.08] bg-[#11151c] p-5 sm:p-8"
    >
      <header className="space-y-2">
        <p className="text-xs font-medium uppercase tracking-[0.18em] text-[#2dd4bf]">
          {evidence.milestone} · {evidence.labels.matrixBenchmarks}
        </p>
        <h2
          id="m722-verified-evidence-heading"
          className="text-2xl font-semibold tracking-tight text-[#f3f5f8]"
        >
          Verified evidence
        </h2>
        <p className="max-w-3xl text-sm leading-relaxed text-[#f3f5f8]">{evidence.claim}</p>
        <p className="text-xs text-[#9aa6b8]">{evidence.summary}</p>
      </header>

      <div className="overflow-x-auto">
        <table className="w-full min-w-[40rem] text-left text-xs text-[#b6c0ce]">
          <thead className="border-b border-white/[0.08] text-[#f3f5f8]">
            <tr>
              {["Test", "Seed", "Full-build wins", "Amortized wins", M722_SAVINGS_COLUMN, "Verdict", "Receipt"].map(
                (heading) => (
                  <th key={heading} scope="col" className="px-2 py-2 font-medium">
                    {heading}
                  </th>
                )
              )}
            </tr>
          </thead>
          <tbody>
            {evidence.rows.map((row) => (
              <tr key={row.seed} className="border-b border-white/[0.08]">
                <th scope="row" className="px-2 py-2 font-normal">{row.stage}</th>
                <td className="px-2 py-2">{row.seed}</td>
                <td className="px-2 py-2">{row.full}</td>
                <td className="px-2 py-2">{row.amortized}</td>
                <td className="px-2 py-2">{row.pairedSaving}</td>
                <td className="px-2 py-2">{row.verdict}</td>
                <td className="px-2 py-2">
                  <a
                    href={M722_GITHUB + "/blob/" + revision + "/" + row.path}
                    target="_blank"
                    rel="noreferrer"
                    className={linkClass}
                    aria-label={"Receipt for seed " + row.seed}
                  >
                    {row.file}
                  </a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs leading-relaxed text-[#9aa6b8]">
        <Parts parts={evidence.billing} revision={revision} />
      </p>
      <p className="text-xs leading-relaxed text-[#b6c0ce]">
        <Parts parts={evidence.savings} revision={revision} />
      </p>
      <p className="text-xs leading-relaxed text-[#9aa6b8]">{evidence.disclosure}</p>

      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-2">
          <h3 className="text-base font-medium text-[#f3f5f8]">Method in brief</h3>
          <ul className="list-disc space-y-2 pl-5 text-xs leading-relaxed text-[#b6c0ce]">
            {evidence.method.map((parts, i) => (
              <li key={i}><Parts parts={parts} revision={revision} /></li>
            ))}
          </ul>
        </div>
        <div className="space-y-2">
          <h3 className="text-base font-medium text-[#f3f5f8]">Limits</h3>
          <ul className="list-disc space-y-2 pl-5 text-xs leading-relaxed text-[#b6c0ce]">
            {evidence.limits.map((parts, i) => (
              <li key={i}><Parts parts={parts} revision={revision} /></li>
            ))}
          </ul>
        </div>
      </div>
    </section>
  );
}

export default M722VerifiedEvidenceCard;
