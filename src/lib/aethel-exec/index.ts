/** aethel.exec/1 public surface. Stateless advisory; see docs/aethel-exec-contract.md. */
export { EXEC_CONTRACT_VERSION, EXEC_LIMITS, REJECTED_CALLER_FIELDS, validateExecRequest, type ExecAdviseRequest } from "./exec-contract";
export { EXEC_MECHANISMS, SELECTOR_ROUTES, selectFrames, type SelectorCode } from "./frame-selector";
export { substrateTable, type ExecSubstrateEntry, type SubstrateAvailability } from "./substrate-view";
export { ACV28_EVIDENCE, EXEC_HARDWARE_STATUS } from "./evidence-ref";
export { adviseEngineSelection, EXEC_NOTICE, EXEC_SELECTOR_ID, type ExecAdviseResponse, type ExecFrameAdvice, type ExecOutcome } from "./advise";
