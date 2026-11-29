/** Serializable evidence card. No node imports, so a client component can take it as props. */

export type EvidenceCard = {
  format: "lerobot" | "generic";
  synthetic: boolean;
  label: string | null;
  status: string;
  step_count: number;
  intervention_count: number;
  active_seconds: number | null;
  mtbi_steps: number | null;
  mtbi_seconds: number | null;
  mtbi_report: string;
  paired: boolean;
  lookback_phi: number | null;
  greedy_phi: number | null;
  delta_phi: number | null;
  failure_state_delta_phi: number | null;
  delta_note: string;
  roe_winner: string | null;
  roe_delta_e_gain: number | null;
  roe_paths: number;
  hashes: {
    observation_sequence: string;
    policy_actions: string;
    intervention_events: string;
    root: string;
  };
  canonical: {
    observation_sequence: string;
    policy_actions: string;
    intervention_events: string;
  };
};
