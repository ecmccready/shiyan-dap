import Link from "next/link";
import {
  ARCHITECTURE,
  COMMERCIAL_PRICES,
  CUSTOMER_STAGES,
  ENGINE_LEAD,
  OFFER_FLOW,
  PRICE_HYPOTHESIS_LABEL,
  THIRTY_DAY_PATH,
  WIRING_STATUS_CLOSE,
  WIRING_STATUS_CONDITIONS,
  WIRING_STATUS_LEAD,
} from "@/lib/commercial/proof-to-pilot";

const card = "min-w-0 break-words rounded-xl border border-zinc-800 p-4";

export function BusinessArchitecture() {
  return (
    <section className="space-y-3" data-business-architecture>
      <h2 className="text-xl font-semibold">Business architecture</h2>
      <p className="text-sm text-zinc-200">{ENGINE_LEAD}</p>
      <dl className="grid gap-3 sm:grid-cols-2">
        {ARCHITECTURE.map((row) => (
          <div key={row.name} className={card}>
            <dt className="font-medium text-white">{row.name}</dt>
            <dd className="mt-1 text-sm text-zinc-400">{row.statement}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function CustomerJourney() {
  return (
    <section className="space-y-3" data-customer-journey>
      <h2 className="text-xl font-semibold">Proof-to-Pilot</h2>
      <p className="text-sm text-zinc-400">
        Five stages. Each one links to the page that already does that work.
      </p>
      <ol className="grid list-none gap-3 p-0 sm:grid-cols-2 lg:grid-cols-5">
        {CUSTOMER_STAGES.map((stage) => (
          <li key={stage.href}>
            <Link href={stage.href} className={`${card} block h-full hover:border-emerald-800`}>
              <p className="font-mono text-xs text-emerald-400">{stage.n}</p>
              <h3 className="mt-1 font-semibold">{stage.name}</h3>
              <p className="mt-2 text-xs text-zinc-400">{stage.summary}</p>
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function CommercialModel() {
  return (
    <section className="space-y-3 rounded-xl border border-amber-900/60 bg-amber-950/20 p-5" data-price-hypothesis>
      <h2 className="text-xl font-semibold">Commercial model</h2>
      <p className="text-xs font-medium uppercase tracking-widest text-amber-300">{PRICE_HYPOTHESIS_LABEL}</p>
      <p className="text-sm text-zinc-400">
        These figures are a test hypothesis. They are not established rates, and this page does not take payment.
      </p>
      <dl className="grid gap-3 sm:grid-cols-2">
        {COMMERCIAL_PRICES.map((row) => (
          <div key={row.name} className="min-w-0">
            <dt className="text-sm text-zinc-400">{row.name}</dt>
            <dd className="font-mono text-zinc-100">{row.terms}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function OfferFlow() {
  return (
    <ol className="list-decimal space-y-2 pl-5 text-sm text-zinc-200" data-offer-flow>
      {OFFER_FLOW.map((step) => (
        <li key={step}>{step}</li>
      ))}
    </ol>
  );
}

export function WiringStatus() {
  return (
    <section className="space-y-3 rounded-xl border border-zinc-800 p-5" data-wiring-status>
      <h2 className="text-lg font-semibold">Wiring status</h2>
      <p className="text-sm text-zinc-300">{WIRING_STATUS_LEAD}</p>
      <ol className="list-decimal space-y-2 pl-5 text-sm text-zinc-300">
        {WIRING_STATUS_CONDITIONS.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ol>
      <p className="text-sm text-zinc-300">{WIRING_STATUS_CLOSE}</p>
    </section>
  );
}

export function ThirtyDayPath() {
  return (
    <section className="space-y-3" data-thirty-day-path>
      <h2 className="text-xl font-semibold">30-day path</h2>
      <p className="text-sm text-zinc-400">
        Assessment, then a baseline, then measured proof, then a paid pilot or a licensing offer.
        No PHI. No clinical claims. Power needs real board. Not yet physically validated.
      </p>
      <ol className="grid list-none gap-3 p-0 sm:grid-cols-2">
        {THIRTY_DAY_PATH.map((step, index) => (
          <li key={step.name} className={card}>
            <p className="font-mono text-xs text-emerald-400">0{index + 1}</p>
            <h3 className="mt-1 font-semibold">
              <Link href={step.href} className="underline decoration-emerald-800 underline-offset-2">
                {step.name}
              </Link>
            </h3>
            <p className="mt-2 text-sm text-zinc-400">{step.detail}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}
