"use client";

import {
  auditAcquisitionGate,
  CUSTOMER_SAVINGS_HREF,
  CUSTOMER_SAVINGS_SUMMARY,
  CUSTOMER_SAVINGS_TITLE,
} from "@/lib/capability/acquisition-gate-audit";

const linkClass = "text-emerald-400 underline underline-offset-2 hover:text-emerald-300";

export function CustomerSavingsPointer() {
  return (
    <p data-customer-savings-pointer>
      <a href={CUSTOMER_SAVINGS_HREF} className={linkClass}>{CUSTOMER_SAVINGS_TITLE}</a>
      {" — "}
      {CUSTOMER_SAVINGS_SUMMARY}
    </p>
  );
}

export function AcquisitionGateAudit() {
  const audit = auditAcquisitionGate();
  return (
    <section
      className="space-y-3"
      data-acquisition-gate-audit
      data-gate-line={audit.line}
      data-gate-status={audit.status}
      data-gate-met={audit.met}
      data-gate-of={audit.of}
      aria-label="Acquisition gate audit"
    >
      <h3 className="text-base font-semibold text-zinc-100">Acquisition gate audit</h3>
      <p className="text-sm text-zinc-200">
        The five conditions are the ones published on /workbench/conditions. The gate is {audit.line}.
        None of them is met by the measured Virtual Silicon results.
      </p>
      <ol className="list-decimal space-y-3 pl-5 text-sm text-zinc-300">
        {audit.conditions.map((condition) => (
          <li key={condition.key} data-gate-condition={condition.key} data-gate-met="false">
            <span className="font-medium text-zinc-100">{condition.id}. {condition.label}</span>
            {" — Not met. "}
            <span>Stated criterion: {condition.telemetryNote}</span>
            {" "}
            <span>{condition.why}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
