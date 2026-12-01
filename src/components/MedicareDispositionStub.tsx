"use client";

import { medicareRecentToneKey, cycleMedicareRecentTone, medicareRecentToneCycleToast, MEDICARE_APPLY_VIEW_EVENT, medicareApplyViewKey, medicareCopyLinkKey, medicareAuditKey, medicareAssetsKey, medicareComplianceKey } from "@/lib/medicare/investigation";
import { MEDICARE_RESET_VIEW_EVENT } from "@/lib/medicare/investigation";
import { medicareRecentToneChips, filterMedicareRecentToasts, medicareCopyRecentToast, type MedicareRecentToneFilter } from "@/lib/medicare/investigation";
import { filterAllKey, MEDICARE_FILTER_ALL_PULSE_EVENT } from "@/lib/medicare/investigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { ProgressBar } from "@/components/MedicareReviewProgress";
import CopyLiveInvestigation from "@/components/CopyLiveInvestigation";
import { MEDICARE_UNREVIEWED_PULSE_EVENT, MEDICARE_PROGRESS_JUMP_EVENT, MEDICARE_TARGET_EVENT, MEDICARE_TARGET_JUMP_EVENT, MEDICARE_UNDO_DEPTH_EVENT, MEDICARE_UNDO_REQUEST_EVENT, MEDICARE_REDO_DEPTH_EVENT, MEDICARE_REDO_REQUEST_EVENT, MEDICARE_HELP_STATE_EVENT, MEDICARE_HELP_CLOSE_EVENT, MEDICARE_TOASTS_STATE_EVENT, MEDICARE_TOASTS_CLEAR_EVENT, MEDICARE_RECENT_STATE_EVENT, MEDICARE_RECENT_SHOWN_STATE_EVENT, MEDICARE_RECENT_CLEAR_EVENT, MEDICARE_RECENT_COPY_EVENT, MEDICARE_RECENT_COPIED_EVENT, firstIncompleteDispositionTarget , cheatsheetOpenChip } from "@/lib/medicare/investigation";
import { MEDICARE_PACK_COPIED_EVENT, medicarePackCopiedToast, medicareKeyCopyPendingOk, MEDICARE_HANDOFF_COPIED_EVENT as MKC_HANDOFF_COPIED, MEDICARE_DISPOSITIONS_COPIED_EVENT as MKC_DISPOSITIONS_COPIED, medicareKeyToastDeferred, MEDICARE_COPY_ROW_TOAST_EVENT, MEDICARE_STICKY_JUMP_TOAST_EVENT, medicareCopyRowToast, COPY_ROW_TOAST_MS, MEDICARE_COPY_ROW_PULSE_EVENT, MEDICARE_LAST_ROW_PULSE_EVENT, unreviewedFilterKey, unreviewedFilterShouldPulse, MEDICARE_UNREVIEWED_FILTER_PULSE_EVENT, clearedKey, clearedShouldPulse, MEDICARE_CLEARED_PULSE_EVENT, needsReviewKey, needsReviewShouldPulse, MEDICARE_NEEDS_REVIEW_PULSE_EVENT, medicareCopyRecentKey, medicareClearRecentKey, medicareClearToastsKey, MEDICARE_REVIEW_DONE_PULSE_EVENT, reviewDoneFilterShouldPulse, medicareToastClickAction, cheatsheetPulse, CHEATSHEET_PULSE_MS, keyTargetPulse, KEY_TARGET_PULSE_MS, noteFocusPulse, NOTE_FOCUS_PULSE_MS, quickNotePulse, QUICK_NOTE_PULSE_MS, bulkSetPulse, BULK_SET_PULSE_MS, undoPulse, UNDO_PULSE_MS, redoPulse, REDO_PULSE_MS, rowFilterPulse, ROW_FILTER_PULSE_MS, rowMatchesFilter, rowFilterEmphasis, type RowFilter, MEDICARE_FILTER_EVENT, commitDisposition, undoDisposition, redoDisposition, applyDispositionNote, DISPOSITION_NOTE_MAX, noteTemplates, appendNoteTemplate, dispositionShortcut, clearToastHistory, medicareToastHistoryJson, removeToastHistoryEntry, restoreMedicareToast, pushToastHistory, dismissedToastHistory, type ToastHistoryEntry, medicareToastCopyText, medicareToastPillLabel, TOAST_PILL_COPIED_MS, medicareCopyAllLabel, medicareToastDurationMs, toastExpiry, toastsAfterLeave, TOAST_LEAVE_GRACE_MS, type MedicareToastId, dismissMedicareToast, clearAllMedicareToasts, showClearAllToasts, medicareEscTarget, MEDICARE_STRIP_STATE_EVENT, MEDICARE_STRIP_COLLAPSE_EVENT, medicareToastStack, handoffReadyToast, handoffReadyAnnotated, HANDOFF_READY_TOAST_MS, emptyRowFilterToast, EMPTY_ROW_FILTER_TOAST_MS, reviewCompleteToast, COMPLETE_TOAST_MS, reviewCompletion, reviewDoneNotesKey, withoutNotesKey, incompleteKey, lastRowKey, firstRowKey, medicareCopyFirstRowKey, medicareCopyLastRowKey, medicareCopySecondRowKey, medicareCopyThirdRowKey, medicareCopyTargetRowKey, keyActionChanges, keyToastText, KEY_TOAST_MS, MEDICARE_KEYMAP, firstAvailableTemplate, moveDispositionTarget, cycleRowFilter, MEDICARE_HANDOFF_FOCUS_EVENT, type DispositionHistory, applyBulkDisposition, filterEmphasis, type DispositionStatus, MEDICARE_REPORT_EVENT, MEDICARE_PROGRESS_EVENT, reviewProgress, applyDisposition, buildInvestigationReport, DISPOSITION_STATUSES, type DispositionInput } from "@/lib/medicare/investigation";
import { MEDICARE_FIRST_UP_PULSE_EVENT } from "@/lib/medicare/investigation";
import { medicareStripToggleKey, medicareResetViewKey, medicareCopyViewKey } from "@/lib/medicare/investigation";
import { readMedicareRowFilter, readMedicareKeyTarget, writeMedicareKeyTarget, writeMedicareRowFilter } from "@/lib/medicare/investigation";
import { medicareAnchorId } from "@/lib/medicare/case-brief";
import { parseMedicareUrlView, resolveMedicareUrlTarget, medicareUrlWithTarget, MEDICARE_URL_TARGET_EVENT, medicareUrlWithTone, MEDICARE_URL_TONE_EVENT } from "@/lib/medicare/view-url";
import type { EvidencePack } from "@/lib/medicare/evidence";

/** Client-only disposition stub over the synthetic fixture. State lives in this tab; nothing is stored or sent. */
export default function MedicareDispositionStub({ pack, highlight }: { pack: EvidencePack; highlight?: string }) {
  const [hist, setHist] = useState<DispositionHistory>({ past: [], present: {}, last_action: null, future: [] });
  const disp = hist.present;
  const commit = (fn: (d: DispositionInput) => DispositionInput, action: string) => setHist((h) => commitDisposition(h, fn(h.present), action));
  const [focusId, setFocusId] = useState<string | null>(null);
  const target = focusId ?? highlight ?? null;
  const [help, setHelp] = useState(false);
  const helpRef = useRef(false);
  const stripRef = useRef<{ packs: boolean; jumps: boolean }>({ packs: false, jumps: false });
  useEffect(() => { const on = (ev: Event) => { const d = (ev as CustomEvent<{ packs?: unknown; jumps?: unknown }>).detail; stripRef.current = { packs: d?.packs === true, jumps: d?.jumps === true }; }; window.addEventListener(MEDICARE_STRIP_STATE_EVENT, on); return () => window.removeEventListener(MEDICARE_STRIP_STATE_EVENT, on); }, []);
  useEffect(() => { helpRef.current = help; });
  const toastCountRef = useRef(0);
  const [toast, setToast] = useState<{ txt: string; at: number } | null>(null);
  const [copyAllAt, setCopyAllAt] = useState<number | null>(null);
  const idsRef = useRef<string[]>([]);
  const histRef = useRef<DispositionHistory>({ past: [], present: {}, last_action: null, future: [] });
  const filterRef = useRef<RowFilter>(null);
  const entryRef = useRef<{ item_id: string; status: string; kind: string; note?: string | null; provider_id?: string | null } | null>(null);
  const targetRef = useRef<{ id: string | null; label: string }>({ id: null, label: "" });
  const keyCopyPendingRef = useRef<{ kind: "dispositions" | "handoff"; at: number; txt: string } | null>(null);
  const undoPulsedRef = useRef(false);
  const [undoPulseAt, setUndoPulseAt] = useState<number | null>(null);
  const [undoPulseNow, setUndoPulseNow] = useState(0);
  const startUndoPulse = () => {
    if (undoPulsedRef.current) return;
    undoPulsedRef.current = true; const t = Date.now(); setUndoPulseAt(t); setUndoPulseNow(t);
    setTimeout(() => setUndoPulseNow(Date.now()), UNDO_PULSE_MS);
  };
  const startUndoPulseRef = useRef(startUndoPulse);
  const startQuickNotePulseRef = useRef<(id: string) => void>(() => {});
  const redoPulsedRef = useRef(false);
  const [redoPulseAt, setRedoPulseAt] = useState<number | null>(null);
  const [redoPulseNow, setRedoPulseNow] = useState(0);
  const startRedoPulse = () => {
    if (redoPulsedRef.current) return;
    redoPulsedRef.current = true; const t = Date.now(); setRedoPulseAt(t); setRedoPulseNow(t);
    setTimeout(() => setRedoPulseNow(Date.now()), REDO_PULSE_MS);
  };
  const startRedoPulseRef = useRef(startRedoPulse); useEffect(() => { startRedoPulseRef.current = startRedoPulse; });
  const [doneToast, setDoneToast] = useState<string | null>(null);
  const [readyToast, setReadyToast] = useState<string | null>(null);
  const [emptyToast, setEmptyToast] = useState<string | null>(null);
  const [copyToast, setCopyToast] = useState<string | null>(null);
  const [toastHist, setToastHist] = useState<ToastHistoryEntry[]>([]);
  const [recentTone, setRecentTone] = useState<MedicareRecentToneFilter>("all");
  const keyPulsedRef = useRef(false);
  const [keyPulseAt, setKeyPulseAt] = useState<number | null>(null);
  const [keyPulseNow, setKeyPulseNow] = useState(0);
  const startKeyPulse = () => {
    if (keyPulsedRef.current) return;
    keyPulsedRef.current = true; const t = Date.now(); setKeyPulseAt(t); setKeyPulseNow(t);
    setTimeout(() => setKeyPulseNow(Date.now()), KEY_TARGET_PULSE_MS);
  };
  const toastHoverRef = useRef(false);
  const deferredRef = useRef<Map<MedicareToastId, () => void>>(new Map());
  const prevCompleteRef = useRef<boolean | null>(null);
  const report = useMemo(() => buildInvestigationReport({ pack, dispositions: disp }), [pack, disp]);
  const entriesRef = useRef(report.entries);
  const topStack = medicareToastStack({ complete: doneToast, empty_filter: emptyToast, handoff_ready: readyToast, copy_row: copyToast });
  const pastToasts = dismissedToastHistory(toastHist, topStack);
  const shownRecent = filterMedicareRecentToasts(pastToasts, recentTone);
  const topStackRef = useRef(topStack);
  const pastToastsRef = useRef(pastToasts);
  const shownRecentRef = useRef(shownRecent);
  useEffect(() => {
    entriesRef.current = report.entries;
    idsRef.current = report.entries.map((e) => e.item_id);
    topStackRef.current = topStack;
    toastCountRef.current = topStack.length;
    pastToastsRef.current = pastToasts;
    shownRecentRef.current = shownRecent;
  });
  useEffect(() => {
    const on = (ev: KeyboardEvent) => {
      const el = ev.target as HTMLElement | null;
      { const sk = medicareStripToggleKey({ key: ev.key, ctrlKey: ev.ctrlKey, metaKey: ev.metaKey, altKey: ev.altKey, targetTag: el?.tagName, editable: el?.isContentEditable }); if (sk) { const b = document.querySelector<HTMLButtonElement>(sk === "packs" ? "[data-medicare-packs-toggle]" : "[data-medicare-jumps-toggle]"); if (b) { ev.preventDefault(); b.click(); return; } } }
      if (medicareRecentToneKey({ key: ev.key, ctrlKey: ev.ctrlKey, metaKey: ev.metaKey, altKey: ev.altKey, targetTag: el?.tagName, editable: el?.isContentEditable })) { ev.preventDefault(); setRecentTone((cur) => { const nx = cycleMedicareRecentTone(cur) as MedicareRecentToneFilter; const at = Date.now(); window.setTimeout(() => { setToast({ txt: medicareRecentToneCycleToast(nx), at }); window.setTimeout(() => setToast((x) => (x && x.at === at ? null : x)), KEY_TOAST_MS); }, 0); return nx; }); return; }
      if (medicareAssetsKey({ key: ev.key, ctrlKey: ev.ctrlKey, metaKey: ev.metaKey, altKey: ev.altKey, targetTag: el?.tagName, editable: el?.isContentEditable })) { const b = document.querySelector<HTMLAnchorElement>('[data-asset-map-chip="medicare"]'); if (b) { ev.preventDefault(); b.click(); return; } }
      if (medicareComplianceKey({ key: ev.key, ctrlKey: ev.ctrlKey, metaKey: ev.metaKey, altKey: ev.altKey, targetTag: el?.tagName, editable: el?.isContentEditable })) { const b = document.querySelector<HTMLAnchorElement>('[data-compliance-chip="medicare"]'); if (b) { ev.preventDefault(); b.click(); return; } }
      if (medicareAuditKey({ key: ev.key, ctrlKey: ev.ctrlKey, metaKey: ev.metaKey, altKey: ev.altKey, targetTag: el?.tagName, editable: el?.isContentEditable })) { const b = document.querySelector<HTMLAnchorElement>('[data-audit-summary-chip="medicare"]'); if (b) { ev.preventDefault(); b.click(); return; } }
      if (medicareCopyLinkKey({ key: ev.key, ctrlKey: ev.ctrlKey, metaKey: ev.metaKey, altKey: ev.altKey, targetTag: el?.tagName, editable: el?.isContentEditable })) { const b = document.querySelector<HTMLButtonElement>('[data-medicare-copy-link="1"]'); if (b) { ev.preventDefault(); b.click(); return; } }
      if (medicareApplyViewKey({ key: ev.key, ctrlKey: ev.ctrlKey, metaKey: ev.metaKey, altKey: ev.altKey, targetTag: el?.tagName, editable: el?.isContentEditable })) { const b = document.querySelector<HTMLButtonElement>('[data-medicare-apply-view="1"]'); if (b) { ev.preventDefault(); b.click(); return; } }
      if (medicareCopyViewKey({ key: ev.key, ctrlKey: ev.ctrlKey, metaKey: ev.metaKey, altKey: ev.altKey, targetTag: el?.tagName, editable: el?.isContentEditable })) { const b = document.querySelector<HTMLButtonElement>('[data-medicare-copy-view="1"]'); if (b) { ev.preventDefault(); b.click(); return; } }
      if (medicareResetViewKey({ key: ev.key, ctrlKey: ev.ctrlKey, metaKey: ev.metaKey, altKey: ev.altKey, targetTag: el?.tagName, editable: el?.isContentEditable })) { const b = document.querySelector<HTMLButtonElement>('[data-medicare-reset-view="1"]'); if (b) { ev.preventDefault(); b.click(); return; } }
      { const pk = medicareCopyRecentKey({ key: ev.key, ctrlKey: ev.ctrlKey, metaKey: ev.metaKey, altKey: ev.altKey, targetTag: el?.tagName, editable: el?.isContentEditable }, shownRecentRef.current.length);
        if (pk) { if (!pk.changed) return; ev.preventDefault(); window.dispatchEvent(new CustomEvent(MEDICARE_RECENT_COPY_EVENT, { detail: pk.toast })); return; } }
      { const ek = medicareClearRecentKey({ key: ev.key, ctrlKey: ev.ctrlKey, metaKey: ev.metaKey, altKey: ev.altKey, targetTag: el?.tagName, editable: el?.isContentEditable }, pastToastsRef.current.length);
        if (ek) { if (!ek.changed) return; ev.preventDefault(); setToastHist((h) => clearToastHistory(h, topStackRef.current)); if (ek.toast) { const at = Date.now(); const txt = ek.toast; setToast({ txt, at }); window.setTimeout(() => setToast((x) => (x && x.at === at ? null : x)), KEY_TOAST_MS); } return; } }
      { const dk = medicareClearToastsKey({ key: ev.key, ctrlKey: ev.ctrlKey, metaKey: ev.metaKey, altKey: ev.altKey, targetTag: el?.tagName, editable: el?.isContentEditable }, topStackRef.current.length);
        if (dk) { if (!dk.changed) return; ev.preventDefault(); const r = clearAllMedicareToasts(topStackRef.current); deferredRef.current.clear(); toastHoverRef.current = false; if (r.cleared.includes("complete")) setDoneToast(null); if (r.cleared.includes("handoff_ready")) setReadyToast(null); if (r.cleared.includes("empty_filter")) setEmptyToast(null); if (r.cleared.includes("copy_row")) setCopyToast(null); if (dk.toast) { const at = Date.now(); const txt = dk.toast; setToast({ txt, at }); window.setTimeout(() => setToast((x) => (x && x.at === at ? null : x)), KEY_TOAST_MS); } return; } }
      const a = dispositionShortcut({ key: ev.key, ctrlKey: ev.ctrlKey, metaKey: ev.metaKey, altKey: ev.altKey, targetTag: el?.tagName, editable: el?.isContentEditable });
      if (!a) return;
      if (a.kind === "copy_investigation") { const c = document.querySelector<HTMLButtonElement>("[data-medicare-investigation-chip]") ?? document.querySelector<HTMLButtonElement>('[data-copy-medicare-json="investigation"]'); if (!c) return; ev.preventDefault(); c.click(); return; }
      if (a.kind === "copy_evidence") { const c = document.querySelector<HTMLButtonElement>("[data-medicare-evidence-chip]") ?? document.querySelector<HTMLButtonElement>('[data-copy-medicare-json="evidence"]'); if (!c) return; ev.preventDefault(); c.click(); return; }
      if (a.kind === "copy_dq") { const c = document.querySelector<HTMLButtonElement>("[data-medicare-dq-chip]") ?? document.querySelector<HTMLButtonElement>('[data-copy-medicare-json="dq"]'); if (!c) return; ev.preventDefault(); c.click(); return; }
      if (a.kind === "copy_baselines") { const c = document.querySelector<HTMLButtonElement>("[data-medicare-baselines-chip]") ?? document.querySelector<HTMLButtonElement>('[data-copy-medicare-json="baselines"]'); if (!c) return; ev.preventDefault(); c.click(); return; }
      if (a.kind === "copy_provenance") { const c = document.querySelector<HTMLButtonElement>("[data-medicare-provenance-chip]") ?? document.querySelector<HTMLButtonElement>('[data-copy-medicare-json="provenance"]'); if (!c) return; ev.preventDefault(); c.click(); return; }
      if (a.kind === "copy_brief") { const c = document.querySelector<HTMLButtonElement>("[data-medicare-brief-chip]"); if (!c) return; ev.preventDefault(); c.click(); return; }
      const btn = a.kind === "dispositions" || a.kind === "handoff" ? document.querySelector<HTMLButtonElement>(a.kind === "handoff" ? "[data-copy-medicare-handoff]" : "[data-copy-medicare-dispositions]") : null;
      const wnBtn = a.kind === "without_notes" ? document.querySelector<HTMLButtonElement>("[data-medicare-without-notes-target]") : null; const wnTarget = wnBtn?.getAttribute("data-medicare-without-notes-target") || null;
      const en = entryRef.current; const hh = histRef.current;
      const changes = keyActionChanges(a, { target_id: targetRef.current.id, target_status: en?.status, target_kind: en?.kind, target_note: en?.note, can_undo: hh.past.length > 0, can_redo: (hh.future?.length ?? 0) > 0, ids: idsRef.current, button_ready: !!btn && !btn.disabled, complete: prevCompleteRef.current === true, without_notes_target: wnTarget, entries: entriesRef.current, row_filter: filterRef.current });
      { const txt = changes && !medicareKeyToastDeferred(a) ? keyToastText(a, a.kind === "move" || a.kind === "last_row" || a.kind === "first_row" || a.kind === "copy_first_row" || a.kind === "copy_last_row" || a.kind === "copy_second_row" || a.kind === "copy_third_row" || a.kind === "filter" ? "" : targetRef.current.label) : null; if (txt) { const at = Date.now(); setToast({ txt, at }); window.setTimeout(() => setToast((x) => (x && x.at === at ? null : x)), KEY_TOAST_MS); } }
      if (a.kind === "help") { ev.preventDefault(); setHelp((x) => !x); return; }
      if (a.kind === "help_close") {
        const tgt = medicareEscTarget(helpRef.current, toastCountRef.current, stripRef.current.packs, stripRef.current.jumps);
        if (tgt === "help") setHelp(false);
        else if (tgt === "packs" || tgt === "jumps") { ev.preventDefault(); window.dispatchEvent(new CustomEvent(MEDICARE_STRIP_COLLAPSE_EVENT, { detail: tgt })); }
        else if (tgt === "toasts") { setDoneToast(null); setEmptyToast(null); setReadyToast(null); setCopyToast(null); }
        return;
      }
      if (a.kind === "undo") { ev.preventDefault(); if (hh.past.length > 0) startUndoPulseRef.current(); setHist(undoDisposition); return; }
      if (a.kind === "redo") { ev.preventDefault(); if ((hh.future?.length ?? 0) > 0) startRedoPulse(); setHist(redoDisposition); return; }
      if (a.kind === "template") {
        const e = entryRef.current; if (!e) return;
        const tpl = firstAvailableTemplate(e.status, e.kind, e.note); if (!tpl) return;
        ev.preventDefault();
        const id = e.item_id; const next = appendNoteTemplate(e.note, tpl);
        setHist((h) => commitDisposition(h, applyDispositionNote(h.present, id, next), `${e.provider_id ?? id} note (key t)`));
        if (next !== e.note) startQuickNotePulseRef.current(id);
        return;
      }
      if (a.kind === "review_notes") { const k = reviewDoneNotesKey(prevCompleteRef.current, filterRef.current); if (!k.changes) return; ev.preventDefault(); if (reviewDoneFilterShouldPulse(false, filterRef.current, k.next)) window.dispatchEvent(new CustomEvent(MEDICARE_REVIEW_DONE_PULSE_EVENT)); window.dispatchEvent(new CustomEvent(MEDICARE_FILTER_EVENT, { detail: k.next })); return; }
      if (a.kind === "incomplete") { if (!incompleteKey(entriesRef.current).changes) return; ev.preventDefault(); window.dispatchEvent(new CustomEvent(MEDICARE_UNREVIEWED_PULSE_EVENT, { detail: entriesRef.current.filter((e) => e?.status === "unreviewed").length })); window.dispatchEvent(new CustomEvent(MEDICARE_PROGRESS_JUMP_EVENT)); return; }
      if (a.kind === "needs_review") { const k = needsReviewKey(entriesRef.current.filter((e) => e?.status === "needs_human_review").length, filterRef.current); if (!k.changes) return; ev.preventDefault(); if (needsReviewShouldPulse(false, filterRef.current, k.next)) window.dispatchEvent(new CustomEvent(MEDICARE_NEEDS_REVIEW_PULSE_EVENT)); window.dispatchEvent(new CustomEvent(MEDICARE_FILTER_EVENT, { detail: k.next })); return; }
      if (a.kind === "unreviewed_filter") { const k = unreviewedFilterKey(entriesRef.current.filter((e) => e?.status === "unreviewed").length, filterRef.current); if (!k.changes) return; ev.preventDefault(); if (unreviewedFilterShouldPulse(false, filterRef.current, k.next)) window.dispatchEvent(new CustomEvent(MEDICARE_UNREVIEWED_FILTER_PULSE_EVENT)); window.dispatchEvent(new CustomEvent(MEDICARE_FILTER_EVENT, { detail: k.next })); return; }
      if (a.kind === "cleared") { const k = clearedKey(entriesRef.current.filter((e) => e?.status === "cleared_pattern_only").length, filterRef.current); if (!k.changes) return; ev.preventDefault(); if (clearedShouldPulse(false, filterRef.current, k.next)) window.dispatchEvent(new CustomEvent(MEDICARE_CLEARED_PULSE_EVENT)); window.dispatchEvent(new CustomEvent(MEDICARE_FILTER_EVENT, { detail: k.next })); return; }
      if (a.kind === "filter_all") { const k = filterAllKey(filterRef.current); if (!k.changes) return; ev.preventDefault(); window.dispatchEvent(new CustomEvent(MEDICARE_FILTER_EVENT, { detail: k.next })); window.dispatchEvent(new CustomEvent(MEDICARE_FILTER_ALL_PULSE_EVENT, { detail: true })); return; }
      if (a.kind === "without_notes") { const k = withoutNotesKey(prevCompleteRef.current === true, wnTarget); if (!k.changes || !wnBtn) return; ev.preventDefault(); wnBtn.click(); return; }
      if (a.kind === "filter") { ev.preventDefault(); window.dispatchEvent(new CustomEvent(MEDICARE_FILTER_EVENT, { detail: cycleRowFilter(filterRef.current) })); return; }
      if (a.kind === "dispositions") { const b = document.querySelector<HTMLButtonElement>("[data-copy-medicare-dispositions]"); if (!b || b.disabled) return; ev.preventDefault(); keyCopyPendingRef.current = { kind: "dispositions", at: Date.now(), txt: keyToastText(a, targetRef.current.label) || "" }; b.scrollIntoView({ block: "nearest" }); b.click(); return; }
      if (a.kind === "handoff") { const b = document.querySelector<HTMLButtonElement>("[data-copy-medicare-handoff]"); if (!b || b.disabled) return; ev.preventDefault(); keyCopyPendingRef.current = { kind: "handoff", at: Date.now(), txt: keyToastText(a, targetRef.current.label) || "" }; b.scrollIntoView({ block: "nearest" }); b.click(); window.dispatchEvent(new CustomEvent(MEDICARE_HANDOFF_FOCUS_EVENT)); return; }
      if (a.kind === "note") { const id = targetRef.current.id; if (!id) return; const inp = document.querySelector<HTMLInputElement>(`[data-medicare-note="${CSS.escape(id)}"]`); if (!inp || inp.disabled) return; ev.preventDefault(); inp.scrollIntoView({ block: "nearest" }); inp.focus(); return; }
      if (a.kind === "copy_first_row") { const k = medicareCopyFirstRowKey(entriesRef.current); if (!k.changes) return; ev.preventDefault(); void navigator.clipboard?.writeText(k.json).then(() => { window.dispatchEvent(new CustomEvent(MEDICARE_COPY_ROW_TOAST_EVENT, { detail: { which: "first", json: k.json } })); window.dispatchEvent(new CustomEvent(MEDICARE_COPY_ROW_PULSE_EVENT, { detail: { which: "first", json: k.json } })); const kt = keyToastText(a, ""); if (kt) { const at = Date.now(); setToast({ txt: kt, at }); window.setTimeout(() => setToast((x) => (x && x.at === at ? null : x)), KEY_TOAST_MS); } }, () => {}); return; }
      if (a.kind === "copy_last_row") { const k = medicareCopyLastRowKey(entriesRef.current); if (!k.changes) return; ev.preventDefault(); void navigator.clipboard?.writeText(k.json).then(() => { window.dispatchEvent(new CustomEvent(MEDICARE_COPY_ROW_TOAST_EVENT, { detail: { which: "last", json: k.json } })); window.dispatchEvent(new CustomEvent(MEDICARE_COPY_ROW_PULSE_EVENT, { detail: { which: "last", json: k.json } })); const kt = keyToastText(a, ""); if (kt) { const at = Date.now(); setToast({ txt: kt, at }); window.setTimeout(() => setToast((x) => (x && x.at === at ? null : x)), KEY_TOAST_MS); } }, () => {}); return; }
      if (a.kind === "copy_second_row") { const k = medicareCopySecondRowKey(entriesRef.current); if (!k.changes) return; ev.preventDefault(); void navigator.clipboard?.writeText(k.json).then(() => { window.dispatchEvent(new CustomEvent(MEDICARE_COPY_ROW_TOAST_EVENT, { detail: { which: "second", json: k.json } })); window.dispatchEvent(new CustomEvent(MEDICARE_COPY_ROW_PULSE_EVENT, { detail: { which: "second", json: k.json } })); const kt = keyToastText(a, ""); if (kt) { const at = Date.now(); setToast({ txt: kt, at }); window.setTimeout(() => setToast((x) => (x && x.at === at ? null : x)), KEY_TOAST_MS); } }, () => {}); return; }
      if (a.kind === "copy_third_row") { const k = medicareCopyThirdRowKey(entriesRef.current); if (!k.changes) return; ev.preventDefault(); void navigator.clipboard?.writeText(k.json).then(() => { window.dispatchEvent(new CustomEvent(MEDICARE_COPY_ROW_TOAST_EVENT, { detail: { which: "third", json: k.json } })); window.dispatchEvent(new CustomEvent(MEDICARE_COPY_ROW_PULSE_EVENT, { detail: { which: "third", json: k.json } })); const kt = keyToastText(a, ""); if (kt) { const at = Date.now(); setToast({ txt: kt, at }); window.setTimeout(() => setToast((x) => (x && x.at === at ? null : x)), KEY_TOAST_MS); } }, () => {}); return; }
      if (a.kind === "copy_target_row") { const k = medicareCopyTargetRowKey(entriesRef.current, targetRef.current.id); if (!k.changes) return; ev.preventDefault(); void navigator.clipboard?.writeText(k.json).then(() => { window.dispatchEvent(new CustomEvent(MEDICARE_COPY_ROW_PULSE_EVENT, { detail: { which: "target", json: k.json } })); const kt = keyToastText(a, ""); if (kt) { const at = Date.now(); setToast({ txt: kt, at }); window.setTimeout(() => setToast((x) => (x && x.at === at ? null : x)), KEY_TOAST_MS); } startKeyPulse(); }, () => {}); return; }
      if (a.kind === "first_row") { const k = firstRowKey(idsRef.current, targetRef.current.id); if (!k.changes || !k.target) return; ev.preventDefault(); window.dispatchEvent(new CustomEvent(MEDICARE_FIRST_UP_PULSE_EVENT, { detail: k.target })); setFocusId(k.target); startKeyPulse(); document.getElementById(medicareAnchorId("disposition", k.target))?.scrollIntoView({ block: "nearest" }); return; }
      if (a.kind === "last_row") { const k = lastRowKey(idsRef.current, targetRef.current.id); if (!k.changes || !k.target) return; ev.preventDefault(); window.dispatchEvent(new CustomEvent(MEDICARE_LAST_ROW_PULSE_EVENT, { detail: k.target })); setFocusId(k.target); startKeyPulse(); document.getElementById(medicareAnchorId("disposition", k.target))?.scrollIntoView({ block: "nearest" }); return; }
      if (a.kind === "move") { const nx = moveDispositionTarget(idsRef.current, targetRef.current.id, a.dir); if (!nx) return; ev.preventDefault(); setFocusId(nx); startKeyPulse(); document.getElementById(medicareAnchorId("disposition", nx))?.scrollIntoView({ block: "nearest" }); return; }
      const t = targetRef.current;
      if (!t.id) return;
      ev.preventDefault();
      const id = t.id;
      setHist((h) => commitDisposition(h, applyDisposition(h.present, id, a.status), `${t.label} → ${a.status} (key)`));
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }, []);
  const [filter, setFilter] = useState<RowFilter>(null);
  const rowFilterHydratedRef = useRef(false);
  useEffect(() => { let st: Storage | null = null; try { st = window.sessionStorage; } catch {} const v = readMedicareRowFilter(st); queueMicrotask(() => { if (v !== null) setFilter(v); rowFilterHydratedRef.current = true; }); }, []);
  const keyTargetHydratedRef = useRef(false);
  useEffect(() => { let st: Storage | null = null; try { st = window.sessionStorage; } catch {} const v = readMedicareKeyTarget(st, idsRef.current); if (v) setFocusId(v); try { const ut = resolveMedicareUrlTarget(parseMedicareUrlView(window.location.search).target, idsRef.current); if (ut) setFocusId(ut); } catch {} keyTargetHydratedRef.current = true; }, []);
  // m_target URL sync: key-target change → replaceState (null keeps URL alone until Reset strips it).
  useEffect(() => { if (!keyTargetHydratedRef.current || focusId === null) return; try { const next = medicareUrlWithTarget(window.location.href, focusId); if (next !== window.location.href) window.history.replaceState(window.history.state, "", next); } catch {} }, [focusId]);
  useEffect(() => { const on = (e: Event) => { const t = resolveMedicareUrlTarget((e as CustomEvent<unknown>).detail, idsRef.current); if (t) setFocusId(t); }; window.addEventListener(MEDICARE_URL_TARGET_EVENT, on); return () => window.removeEventListener(MEDICARE_URL_TARGET_EVENT, on); }, []);
  useEffect(() => { if (!keyTargetHydratedRef.current || focusId === null) return; let st: Storage | null = null; try { st = window.sessionStorage; } catch {} writeMedicareKeyTarget(st, focusId, idsRef.current); }, [focusId]);
  useEffect(() => { const on = (e: Event) => { const d = (e as CustomEvent<{ rowFilter: RowFilter; keyTarget: string | null }>).detail; if (!d) return; setFilter(d.rowFilter); setFocusId(d.keyTarget); }; window.addEventListener(MEDICARE_APPLY_VIEW_EVENT, on); return () => window.removeEventListener(MEDICARE_APPLY_VIEW_EVENT, on); }, []);
  useEffect(() => { const on = () => { setFilter(null); setFocusId(null); }; window.addEventListener(MEDICARE_RESET_VIEW_EVENT, on); return () => window.removeEventListener(MEDICARE_RESET_VIEW_EVENT, on); }, []);
  useEffect(() => { if (!rowFilterHydratedRef.current) return; let st: Storage | null = null; try { st = window.sessionStorage; } catch {} writeMedicareRowFilter(st, filter); }, [filter]);
  useEffect(() => { filterRef.current = filter; });
  useEffect(() => {
    const on = (ev: Event) => { const d = (ev as CustomEvent<RowFilter>).detail; setFilter(typeof d === "string" ? d : null); };
    window.addEventListener(MEDICARE_FILTER_EVENT, on);
    return () => window.removeEventListener(MEDICARE_FILTER_EVENT, on);
  }, []);
  const rowFilterPulsedRef = useRef(false);
  const [rowFilterPulseAt, setRowFilterPulseAt] = useState<number | null>(null);
  const [rowFilterPulseNow, setRowFilterPulseNow] = useState(0);
  useEffect(() => {
    if (!filter || rowFilterPulsedRef.current) return;
    rowFilterPulsedRef.current = true; const t = Date.now(); setRowFilterPulseAt(t); setRowFilterPulseNow(t);
    const id = setTimeout(() => setRowFilterPulseNow(Date.now()), ROW_FILTER_PULSE_MS); return () => clearTimeout(id);
  }, [filter]);
  const bulkPulsedRef = useRef(false);
  const [bulkPulseAt, setBulkPulseAt] = useState<number | null>(null);
  const [bulkPulseNow, setBulkPulseNow] = useState(0);
  const startBulkPulse = () => {
    if (bulkPulsedRef.current) return;
    bulkPulsedRef.current = true; queueMicrotask(() => { const t = Date.now(); setBulkPulseAt(t); setBulkPulseNow(t); });
    setTimeout(() => setBulkPulseNow(Date.now()), BULK_SET_PULSE_MS);
  };
  const helpPulsedRef = useRef(false);
  const [helpPulseAt, setHelpPulseAt] = useState<number | null>(null);
  const [helpPulseNow, setHelpPulseNow] = useState(0);
  useEffect(() => {
    if (!help || helpPulsedRef.current) return;
    helpPulsedRef.current = true; const t = Date.now(); setHelpPulseAt(t); setHelpPulseNow(t);
    const h = setTimeout(() => setHelpPulseNow(Date.now()), CHEATSHEET_PULSE_MS);
    return () => clearTimeout(h);
  }, [help]);
  const notePulsedRef = useRef(false);
  const [notePulse, setNotePulse] = useState<{ id: string; at: number } | null>(null);
  const [notePulseNow, setNotePulseNow] = useState(0);
  const startNotePulse = (id: string) => {
    if (notePulsedRef.current) return;
    notePulsedRef.current = true; const t = Date.now(); setNotePulse({ id, at: t }); setNotePulseNow(t);
    setTimeout(() => setNotePulseNow(Date.now()), NOTE_FOCUS_PULSE_MS);
  };
  const quickNotePulsedRef = useRef(false);
  const [quickNotePulseState, setQuickNotePulseState] = useState<{ id: string; at: number } | null>(null);
  const [quickNotePulseNow, setQuickNotePulseNow] = useState(0);
  useEffect(() => { startQuickNotePulseRef.current = (id: string) => {
    if (quickNotePulsedRef.current) return;
    quickNotePulsedRef.current = true; const t = Date.now(); setQuickNotePulseState({ id, at: t }); setQuickNotePulseNow(t);
    setTimeout(() => setQuickNotePulseNow(Date.now()), QUICK_NOTE_PULSE_MS);
  }; });
  const undoPulsing = undoPulse(undoPulseAt, undoPulseNow, undoPulseAt != null);
  const redoPulsing = redoPulse(redoPulseAt, redoPulseNow, redoPulseAt != null);
  const bulkPulsing = bulkSetPulse(bulkPulseAt, bulkPulseNow, bulkPulseAt != null);
  const rowFilterPulsing = rowFilterPulse(rowFilterPulseAt, rowFilterPulseNow, filter);
  const progress = useMemo(() => reviewProgress(report), [report]);
  const expireToast = (id: MedicareToastId, clear: () => void) => { if (toastExpiry(toastHoverRef.current) === "defer") deferredRef.current.set(id, clear); else clear(); };
  const leaveStack = (showing: readonly { id: MedicareToastId }[]) => {
    toastHoverRef.current = false;
    window.setTimeout(() => { if (toastHoverRef.current) return; for (const id of toastsAfterLeave(deferredRef.current.keys(), showing)) deferredRef.current.get(id)?.(); deferredRef.current.clear(); }, TOAST_LEAVE_GRACE_MS);
  };
  useEffect(() => {
    const txt = reviewCompleteToast(prevCompleteRef.current, progress);
    prevCompleteRef.current = reviewCompletion(progress).complete;
    if (!txt) { if (!prevCompleteRef.current) setDoneToast(null); return; }
    setDoneToast(txt);
    window.setTimeout(() => expireToast("complete", () => setDoneToast((x) => (x === txt ? null : x))), COMPLETE_TOAST_MS);
  }, [progress]);
  const prevReadyRef = useRef<boolean | null>(null);
  useEffect(() => {
    const txt = handoffReadyToast(prevReadyRef.current, report);
    prevReadyRef.current = handoffReadyAnnotated(report).ready;
    if (!prevReadyRef.current) { setReadyToast(null); return; }
    if (!txt) return;
    setReadyToast(txt);
    window.setTimeout(() => expireToast("handoff_ready", () => setReadyToast((x) => (x === txt ? null : x))), HANDOFF_READY_TOAST_MS);
  }, [report]);
  useEffect(() => { const on = (ev: Event) => { const d = (ev as CustomEvent<{ which?: unknown; json?: unknown }>).detail; const txt = medicareCopyRowToast(d?.which, d?.json); if (!txt) return; setCopyToast(null); window.setTimeout(() => { setCopyToast(txt); window.setTimeout(() => expireToast("copy_row", () => setCopyToast((x) => (x === txt ? null : x))), COPY_ROW_TOAST_MS); }, 0); }; window.addEventListener(MEDICARE_COPY_ROW_TOAST_EVENT, on); return () => window.removeEventListener(MEDICARE_COPY_ROW_TOAST_EVENT, on); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const on = (ev: Event) => { const txt = (ev as CustomEvent<unknown>).detail; if (typeof txt !== "string" || !txt) return; setCopyToast(null); window.setTimeout(() => { setCopyToast(txt); window.setTimeout(() => expireToast("copy_row", () => setCopyToast((x) => (x === txt ? null : x))), COPY_ROW_TOAST_MS); }, 0); }; window.addEventListener(MEDICARE_STICKY_JUMP_TOAST_EVENT, on); return () => window.removeEventListener(MEDICARE_STICKY_JUMP_TOAST_EVENT, on); }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [pillCopied, setPillCopied] = useState<{ key: string; at: number } | null>(null);
  const emptyTxt = emptyRowFilterToast(filter, report.entries);
  useEffect(() => {
    queueMicrotask(() => { setEmptyToast(emptyTxt); });
    if (!emptyTxt) return;
    const id = window.setTimeout(() => expireToast("empty_filter", () => setEmptyToast(null)), EMPTY_ROW_FILTER_TOAST_MS);
    return () => window.clearTimeout(id);
  }, [emptyTxt]);
  useEffect(() => { window.dispatchEvent(new CustomEvent(MEDICARE_PROGRESS_EVENT, { detail: progress })); window.dispatchEvent(new CustomEvent(MEDICARE_REPORT_EVENT, { detail: report })); }, [progress, report]);
  const targetEntry = report.entries.find((e) => e.item_id === target);
  const targetLabel = targetEntry ? targetEntry.provider_id ?? targetEntry.item_id : "";
  useEffect(() => { window.dispatchEvent(new CustomEvent(MEDICARE_UNDO_DEPTH_EVENT, { detail: hist.past.length })); }, [hist.past.length]);
  useEffect(() => {
    const on = () => { if (!histRef.current.past.length) return; startUndoPulseRef.current(); setHist(undoDisposition); };
    window.addEventListener(MEDICARE_UNDO_REQUEST_EVENT, on);
    return () => window.removeEventListener(MEDICARE_UNDO_REQUEST_EVENT, on);
  }, []);
  useEffect(() => { window.dispatchEvent(new CustomEvent(MEDICARE_REDO_DEPTH_EVENT, { detail: (hist.future ?? []).length })); }, [hist.future]);
  useEffect(() => {
    const on = () => { if (!(histRef.current.future ?? []).length) return; startRedoPulseRef.current(); setHist(redoDisposition); };
    window.addEventListener(MEDICARE_REDO_REQUEST_EVENT, on);
    return () => window.removeEventListener(MEDICARE_REDO_REQUEST_EVENT, on);
  }, []);
  useEffect(() => { window.dispatchEvent(new CustomEvent(MEDICARE_HELP_STATE_EVENT, { detail: help })); }, [help]);
  useEffect(() => { const on = () => setHelp(false); window.addEventListener(MEDICARE_HELP_CLOSE_EVENT, on); return () => window.removeEventListener(MEDICARE_HELP_CLOSE_EVENT, on); }, []);
  useEffect(() => { window.dispatchEvent(new CustomEvent(MEDICARE_TARGET_EVENT, { detail: target })); }, [target]);
  useEffect(() => {
    const on = (ev: Event) => { const id = (ev as CustomEvent<unknown>).detail; if (typeof id !== "string" || !entriesRef.current.some((e) => e.item_id === id)) return; setFilter(null); window.dispatchEvent(new CustomEvent(MEDICARE_FILTER_EVENT, { detail: null })); setFocusId(id); startKeyPulse(); setTimeout(() => document.getElementById(medicareAnchorId("disposition", id))?.scrollIntoView({ behavior: "smooth", block: "center" }), 0); };
    window.addEventListener(MEDICARE_TARGET_JUMP_EVENT, on);
    return () => window.removeEventListener(MEDICARE_TARGET_JUMP_EVENT, on);
  }, []);
  useEffect(() => {
    const on = () => { const id = firstIncompleteDispositionTarget(entriesRef.current); if (!id) return; setFilter(null); window.dispatchEvent(new CustomEvent(MEDICARE_FILTER_EVENT, { detail: null })); setFocusId(id); startKeyPulse(); setTimeout(() => document.getElementById(medicareAnchorId("disposition", id))?.scrollIntoView({ behavior: "smooth", block: "center" }), 0); };
    window.addEventListener(MEDICARE_PROGRESS_JUMP_EVENT, on);
    return () => window.removeEventListener(MEDICARE_PROGRESS_JUMP_EVENT, on);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { histRef.current = hist; entryRef.current = targetEntry ?? null; targetRef.current = { id: targetEntry ? targetEntry.item_id : null, label: targetLabel }; });
  const topKey = topStack.map((t) => medicareToastCopyText(t)).join("\n");
  useEffect(() => { if (topStack.length) queueMicrotask(() => { setToastHist((h) => pushToastHistory(h, topStack)); }); }, [topKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { window.dispatchEvent(new CustomEvent(MEDICARE_TOASTS_STATE_EVENT, { detail: topStack.length })); }, [topStack.length]);
  useEffect(() => { window.dispatchEvent(new CustomEvent(MEDICARE_RECENT_STATE_EVENT, { detail: pastToasts.length })); }, [pastToasts.length]);
  const recentToneRef = useRef(recentTone); useEffect(() => { recentToneRef.current = recentTone; });
  // m_tone: URL overrides on mount; chip changes replaceState (no history); Apply link / Apply view / Reset set it via MEDICARE_URL_TONE_EVENT. Missing = all.
  const mToneReadyRef = useRef(false);
  useEffect(() => { const t = parseMedicareUrlView(window.location.search).tone; if (t) queueMicrotask(() => { setRecentTone(t as MedicareRecentToneFilter); }); }, []);
  useEffect(() => { if (!mToneReadyRef.current) { mToneReadyRef.current = true; return; } try { const next = medicareUrlWithTone(window.location.href, recentTone); if (next !== window.location.href) window.history.replaceState(window.history.state, "", next); } catch {} }, [recentTone]);
  useEffect(() => { const on = (cev: Event) => { const d = (cev as CustomEvent<unknown>).detail; setRecentTone(d === "green" || d === "amber" ? d : "all"); }; window.addEventListener(MEDICARE_URL_TONE_EVENT, on); return () => window.removeEventListener(MEDICARE_URL_TONE_EVENT, on); }, []);
  useEffect(() => { window.dispatchEvent(new CustomEvent(MEDICARE_RECENT_SHOWN_STATE_EVENT, { detail: { count: shownRecent.length, tone: recentTone } })); }, [shownRecent.length, recentTone]);
  useEffect(() => { const on = (cev: Event) => { const txt = medicarePackCopiedToast((cev as CustomEvent<unknown>).detail); if (!txt) return; const at = Date.now(); setToast({ txt, at }); window.setTimeout(() => setToast((x) => (x && x.at === at ? null : x)), KEY_TOAST_MS); }; window.addEventListener(MEDICARE_PACK_COPIED_EVENT, on); return () => window.removeEventListener(MEDICARE_PACK_COPIED_EVENT, on); }, []);
  useEffect(() => { const mk = (kind: "dispositions" | "handoff") => () => { const p = keyCopyPendingRef.current; const now = Date.now(); if (!medicareKeyCopyPendingOk(p, kind, now) || !p) return; keyCopyPendingRef.current = null; const at = now; setToast({ txt: p.txt, at }); window.setTimeout(() => setToast((x) => (x && x.at === at ? null : x)), KEY_TOAST_MS); }; const d = mk("dispositions"), h = mk("handoff"); window.addEventListener(MKC_DISPOSITIONS_COPIED, d); window.addEventListener(MKC_HANDOFF_COPIED, h); return () => { window.removeEventListener(MKC_DISPOSITIONS_COPIED, d); window.removeEventListener(MKC_HANDOFF_COPIED, h); }; }, []);
  useEffect(() => { const on = (cev: Event) => { const keyTxt = (cev as CustomEvent<unknown>).detail; const past = shownRecentRef.current; const tn = recentToneRef.current; if (past.length < 1) return; void navigator.clipboard?.writeText(medicareToastHistoryJson(past)).then(() => { const at = Date.now(); window.dispatchEvent(new CustomEvent(MEDICARE_RECENT_COPIED_EVENT, { detail: at })); setToast({ txt: typeof keyTxt === "string" && tn === "all" ? keyTxt : medicareCopyRecentToast(past.length, tn), at }); window.setTimeout(() => setToast((x) => (x && x.at === at ? null : x)), KEY_TOAST_MS); }, () => {}); }; window.addEventListener(MEDICARE_RECENT_COPY_EVENT, on); return () => window.removeEventListener(MEDICARE_RECENT_COPY_EVENT, on); }, []);
  useEffect(() => { const on = () => setToastHist((h) => clearToastHistory(h, topStackRef.current)); window.addEventListener(MEDICARE_RECENT_CLEAR_EVENT, on); return () => window.removeEventListener(MEDICARE_RECENT_CLEAR_EVENT, on); }, []);
  useEffect(() => { const on = () => { const st = topStackRef.current; if (st.length < 1) return; const r = clearAllMedicareToasts(st); deferredRef.current.clear(); toastHoverRef.current = false; if (r.cleared.includes("complete")) setDoneToast(null); if (r.cleared.includes("handoff_ready")) setReadyToast(null); if (r.cleared.includes("empty_filter")) setEmptyToast(null); if (r.cleared.includes("copy_row")) setCopyToast(null); }; window.addEventListener(MEDICARE_TOASTS_CLEAR_EVENT, on); return () => window.removeEventListener(MEDICARE_TOASTS_CLEAR_EVENT, on); }, []);
  return (
    <div data-medicare-disposition-stub className="space-y-2">
      {(() => { const stack = medicareToastStack({ complete: doneToast, empty_filter: emptyToast, handoff_ready: readyToast, copy_row: copyToast }); return stack.length ? (
        <>
        <style>{`@keyframes medicare-toast-timebar{from{transform:scaleX(1)}to{transform:scaleX(0)}}.medicare-toast-timebar{animation-name:medicare-toast-timebar;animation-timing-function:linear;animation-fill-mode:forwards}[data-medicare-toast-stack]:hover .medicare-toast-timebar{animation-play-state:paused}@media (prefers-reduced-motion: reduce){.medicare-toast-timebar{animation:none}}`}</style>
        <div data-medicare-toast-stack className="fixed top-6 left-1/2 -translate-x-1/2 z-50 flex w-max max-w-[92vw] flex-col items-center gap-2 pointer-events-none">
          {showClearAllToasts(stack) && (
            <button type="button" data-medicare-toast-clear-all title="Dismiss all top toasts (Esc) · Recent toasts kept" onMouseEnter={() => { toastHoverRef.current = true; }}
              onClick={() => { const r = clearAllMedicareToasts(stack); deferredRef.current.clear(); toastHoverRef.current = false; if (r.cleared.includes("complete")) setDoneToast(null); if (r.cleared.includes("handoff_ready")) setReadyToast(null); if (r.cleared.includes("empty_filter")) setEmptyToast(null); if (r.cleared.includes("copy_row")) setCopyToast(null); }}
              className="pointer-events-auto self-end rounded-full border-2 border-white bg-zinc-950/90 px-3 py-1 text-xs font-bold text-white shadow-lg hover:bg-white hover:text-black">✕ Clear all {stack.length} <kbd className="ml-1 rounded border border-white/50 px-1 font-mono text-[10px]">Esc</kbd></button>
          )}
          {stack.map((t) => (
            <div key={t.id} {...{ [`data-medicare-${t.id === "complete" ? "complete" : t.id === "empty_filter" ? "empty-filter" : "handoff-ready"}-toast`]: true }} role="status" aria-live="polite" title={medicareToastClickAction(t.id) === "reset_filter" ? "Click to reset filter to All (text copied too) · hover to keep" : "Click to copy and dismiss · hover to keep"} data-medicare-toast-dismiss={t.id} data-medicare-toast-action={medicareToastClickAction(t.id)} onMouseEnter={() => { toastHoverRef.current = true; }} onMouseLeave={() => leaveStack(stack)}
              onClick={() => { const reset = medicareToastClickAction(t.id) === "reset_filter"; if (reset) { setFilter(null); window.dispatchEvent(new CustomEvent(MEDICARE_FILTER_EVENT, { detail: null })); } const cp = medicareToastCopyText(t); if (cp) void navigator.clipboard?.writeText(cp).then(() => { const at = Date.now(); setToast({ txt: reset ? "Filter reset to All · toast text copied" : "copied toast text", at }); window.setTimeout(() => setToast((x) => (x && x.at === at ? null : x)), KEY_TOAST_MS); }, () => {}); leaveStack(dismissMedicareToast(stack, t.id)); const keep = new Set(dismissMedicareToast(stack, t.id).map((x) => x.id)); if (!keep.has("complete")) setDoneToast(null); if (!keep.has("handoff_ready")) setReadyToast(null); if (!keep.has("empty_filter")) setEmptyToast(null); if (!keep.has("copy_row")) setCopyToast(null); }}
              className={`relative overflow-hidden pointer-events-auto cursor-pointer hover:brightness-110 rounded-2xl border-2 border-white px-6 py-3 text-base font-bold text-black shadow-2xl ${t.tone === "amber" ? "bg-amber-400 shadow-amber-500/40" : t.id === "handoff_ready" ? "bg-emerald-500 shadow-emerald-500/40" : "bg-emerald-400 shadow-emerald-500/40"}`}>
              {t.tone === "amber" ? "⚠ " : ""}{t.text}<span aria-hidden className="ml-3 text-black/50">✕</span>
              <span key={t.text} aria-hidden data-medicare-toast-timebar className="medicare-toast-timebar absolute left-3 right-3 bottom-1 block h-1 origin-left rounded-full bg-black/40" style={{ animationDuration: `${medicareToastDurationMs(t.id)}ms` }} />
            </div>
          ))}
        </div>
        </>
      ) : null; })()}
      {toast && (
        <div data-medicare-key-toast role="status" aria-live="polite" className="fixed bottom-16 left-1/2 -translate-x-1/2 z-50 rounded-full border-2 border-amber-300 bg-zinc-950 px-5 py-2 text-sm font-semibold text-amber-200 shadow-lg shadow-amber-500/30">
          ⌨ {toast.txt}
        </div>
      )}
      {help && (
        <div data-medicare-cheatsheet role="dialog" aria-label="Keyboard shortcuts" className="fixed inset-0 z-50 flex items-center justify-center bg-black/70" onClick={() => setHelp(false)}>
          {(() => { const kc = cheatsheetOpenChip(help); return kc.show ? <button type="button" data-medicare-cheatsheet-keys-open title="Close keyboard cheat sheet (same as Esc / ?)" className="fixed top-3 right-3 z-[70] cursor-pointer rounded-full border-2 border-amber-300 bg-zinc-950 px-3 py-1 text-xs font-semibold text-amber-200 shadow-lg hover:bg-amber-500/20" onClick={(e) => { e.stopPropagation(); setHelp(false); }}>{kc.label}</button> : null; })()}
          <div data-pulsing={cheatsheetPulse(helpPulseAt, helpPulseNow, help) ? "1" : undefined} className={`max-w-md w-full rounded-2xl border-2 border-amber-300 bg-zinc-950 p-5 shadow-2xl shadow-amber-500/20${cheatsheetPulse(helpPulseAt, helpPulseNow, help) ? " ring-4 ring-amber-300 shadow-[0_0_24px_rgba(251,191,36,0.8)] motion-safe:animate-pulse" : ""}`} onClick={(ev) => ev.stopPropagation()}>
            <p className="text-amber-300 text-sm font-bold uppercase tracking-widest mb-3">Keyboard · Medicare review</p>
            <table className="w-full text-sm"><tbody>
              {MEDICARE_KEYMAP.map((k) => (
                <tr key={k.key}><td className="pr-3 py-0.5 whitespace-nowrap"><kbd className="rounded border border-amber-300/70 bg-zinc-900 px-1.5 font-mono text-amber-100">{k.key === "Escape" ? "Esc" : k.key}</kbd></td><td className="text-zinc-200">{k.does}</td></tr>
              ))}
            </tbody></table>
            <p className="mt-3 text-xs text-zinc-500">Keys work outside text fields; Ctrl / Alt / Cmd are left to the browser. Review state only, this tab.</p>
            <button type="button" onClick={() => setHelp(false)} className="mt-3 rounded-full border border-amber-300 px-4 py-1 text-xs text-amber-200">Close (Esc)</button>
          </div>
        </div>
      )}
      <p className="text-emerald-400 text-xs">Reviewer disposition (stub, this tab only)</p>
      {pastToasts.length > 0 && (
        <div data-medicare-toast-history className="rounded-xl border-2 border-amber-300/80 bg-zinc-950 px-3 py-2 text-xs space-y-1">
          <div className="flex items-center justify-between gap-2">
            <p className="text-amber-300 font-semibold uppercase tracking-widest">Recent toasts · last {pastToasts.length} (click to re-copy · 📌 to re-show)</p>
            <div className="flex gap-2">
            <button type="button" data-medicare-toast-history-copy-all data-medicare-toast-history-copy-all-copied={copyAllAt !== null ? "" : undefined} title="Copy all recent toasts as one JSON pack (this tab)" onClick={() => { void navigator.clipboard?.writeText(medicareToastHistoryJson(shownRecent)).then(() => { const at = Date.now(); setCopyAllAt(at); window.setTimeout(() => setCopyAllAt((x) => (x === at ? null : x)), TOAST_PILL_COPIED_MS); setToast({ txt: medicareCopyRecentToast(shownRecent.length, recentTone), at }); window.setTimeout(() => setToast((x) => (x && x.at === at ? null : x)), KEY_TOAST_MS); }, () => {}); }}
              className={copyAllAt !== null ? "rounded-full border border-green-400 bg-green-500 px-3 py-0.5 font-semibold text-black motion-safe:animate-pulse" : "rounded-full border border-amber-300 px-3 py-0.5 font-semibold text-amber-200 hover:bg-amber-300 hover:text-black"}>{medicareCopyAllLabel(copyAllAt, copyAllAt ?? 0)}</button>
            <button type="button" data-medicare-toast-history-clear title="Clear recent toasts (this tab)" onClick={() => setToastHist((h) => clearToastHistory(h, topStack))}
              className="rounded-full border border-amber-300 px-3 py-0.5 font-semibold text-amber-200 hover:bg-amber-300 hover:text-black">Clear</button>
            </div>
          </div>
          <div data-medicare-toast-history-filters className="flex flex-wrap gap-1">
            {medicareRecentToneChips(pastToasts, recentTone).map((ch) => (
              <button key={ch.tone} type="button" data-medicare-toast-history-filter={ch.tone} data-active={ch.active ? "1" : undefined} title={`Show ${ch.tone === "all" ? "all" : ch.tone} recent toasts (this tab) · ⧉ Copy all copies the filtered set`}
                onClick={() => setRecentTone(ch.tone)}
                className={`rounded-full border px-2 py-0.5 font-semibold ${ch.active ? "border-amber-300 bg-amber-300 text-black" : "border-zinc-600 text-zinc-300 hover:bg-zinc-700"}`}>{ch.label}</button>
            ))}
          </div>
          {shownRecent.length === 0 && <p data-medicare-toast-history-filter-empty className="text-zinc-400">No {recentTone} toasts — <button type="button" className="underline" onClick={() => setRecentTone("all")}>show all</button></p>}
          <ul className="flex flex-wrap gap-2">
            {shownRecent.map((h) => (
              <li key={medicareToastCopyText(h)}>
                <button type="button" data-medicare-toast-history-item={h.id} title="Copy this toast text again"
                  onClick={() => { const cp = medicareToastCopyText(h); void navigator.clipboard?.writeText(cp).then(() => { const at = Date.now(); setPillCopied({ key: cp, at }); window.setTimeout(() => setPillCopied((x) => (x && x.at === at ? null : x)), TOAST_PILL_COPIED_MS); setToast({ txt: "copied toast text", at }); window.setTimeout(() => setToast((x) => (x && x.at === at ? null : x)), KEY_TOAST_MS); }, () => {}); }}
                  data-medicare-toast-history-copied={pillCopied?.key === medicareToastCopyText(h) ? "" : undefined}
                  className={`max-w-[28rem] truncate rounded-full border px-3 py-0.5 text-left font-semibold transition-colors ${pillCopied?.key === medicareToastCopyText(h) ? "border-emerald-300 bg-emerald-400 text-black ring-2 ring-emerald-300 motion-safe:animate-pulse" : h.tone === "amber" ? "border-amber-400 text-amber-200" : "border-emerald-400 text-emerald-200"}`}>
                  {medicareToastPillLabel(h, pillCopied, pillCopied ? pillCopied.at : 0)}
                </button>
                <button type="button" data-medicare-toast-history-restore={h.id} title="Re-show this toast at the top (this tab)" aria-label="Restore toast"
                  onClick={() => { const r = restoreMedicareToast(h, topStack); if (!r) return; const txt = r.text; if (r.id === "complete") { setDoneToast(txt); window.setTimeout(() => expireToast("complete", () => setDoneToast((x) => (x === txt ? null : x))), COMPLETE_TOAST_MS); } else if (r.id === "handoff_ready") { setReadyToast(txt); window.setTimeout(() => expireToast("handoff_ready", () => setReadyToast((x) => (x === txt ? null : x))), HANDOFF_READY_TOAST_MS); } else if (r.id === "copy_row") { setCopyToast(txt); window.setTimeout(() => expireToast("copy_row", () => setCopyToast((x) => (x === txt ? null : x))), COPY_ROW_TOAST_MS); } else { setEmptyToast(txt); window.setTimeout(() => expireToast("empty_filter", () => setEmptyToast((x) => (x === txt ? null : x))), EMPTY_ROW_FILTER_TOAST_MS); } }}
                  className="ml-1 rounded-full border border-sky-400 px-2 py-0.5 font-semibold text-sky-200 hover:bg-sky-400 hover:text-black">📌 Restore</button>
                <button type="button" data-medicare-toast-history-remove={h.id} title="Remove this toast from Recent (this tab)" aria-label="Remove recent toast"
                  onClick={() => setToastHist((x) => removeToastHistoryEntry(x, h))}
                  className="ml-1 rounded-full border border-zinc-500 px-1.5 py-0.5 font-semibold text-zinc-300 hover:bg-zinc-500 hover:text-black">✕</button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <p data-medicare-shortcut-hint className="text-[11px] text-zinc-500">
        Keys: <kbd className="rounded border border-zinc-600 px-1">1</kbd> needs_human_review · <kbd className="rounded border border-zinc-600 px-1">2</kbd> cleared_pattern_only · <kbd className="rounded border border-zinc-600 px-1">3</kbd> unreviewed · <kbd className="rounded border border-zinc-600 px-1">u</kbd> undo · <kbd className="rounded border border-zinc-600 px-1">r</kbd> redo · <kbd className="rounded border border-zinc-600 px-1">j</kbd>/<kbd className="rounded border border-zinc-600 px-1">k</kbd> move target · <kbd className="rounded border border-zinc-600 px-1">n</kbd> note (after a status) · <kbd className="rounded border border-zinc-600 px-1">h</kbd> copy 📦 hand-off pack · <kbd className="rounded border border-zinc-600 px-1">y</kbd> copy dispositions JSON (or sticky ⧉ Dispositions chip) · <kbd className="rounded border border-zinc-600 px-1">f</kbd> cycle filter · <kbd className="rounded border border-zinc-600 px-1">t</kbd> quick note · <kbd className="rounded border border-zinc-600 px-1">o</kbd> copy case brief · <kbd className="rounded border border-zinc-600 px-1">s</kbd> copy target row JSON · <button type="button" data-medicare-cheatsheet-open onClick={() => setHelp(true)} className="rounded border border-amber-400 px-1 text-amber-300 font-semibold">?</button> all keys{filter ? <span data-medicare-key-filter className="ml-1 text-white">({filter})</span> : null} — on {targetEntry ? <span className="text-sky-300 font-mono">{targetLabel}</span> : "no row"} (click a row or press j/k to target it)
      </p>
      <ProgressBar p={progress} />
      {filter && (
        <p className={`text-xs text-zinc-300 rounded${rowFilterPulsing ? " ring-4 ring-amber-300 shadow-[0_0_16px_rgba(251,191,36,0.8)] motion-safe:animate-pulse" : ""}`} data-medicare-filter-note data-pulsing={rowFilterPulsing ? "1" : undefined}>Filtered: {filter === "has_note" ? "rows with notes" : filter} ({report.entries.filter((e) => rowMatchesFilter(e, filter)).length}) · <button type="button" className="underline" onClick={() => { setFilter(null); window.dispatchEvent(new CustomEvent(MEDICARE_FILTER_EVENT, { detail: null })); }}>Show all</button></p>
      )}
      {filter && (() => {
        const visible = report.entries.filter((e) => rowMatchesFilter(e, filter)).map((e) => e.item_id);
        const bulk = (to: DispositionStatus) => {
          commit((d) => applyBulkDisposition(d, visible, to), `set ${visible.length} to ${to}`);
          const nf: RowFilter = filter === "has_note" && to !== "unreviewed" ? "has_note" : to; setFilter(nf); window.dispatchEvent(new CustomEvent(MEDICARE_FILTER_EVENT, { detail: nf }));
        };
        return visible.length > 0 ? (
          <div data-medicare-bulk data-pulsing={bulkPulsing ? "1" : undefined} className={`flex flex-wrap items-center gap-2 text-xs rounded${bulkPulsing ? " ring-4 ring-amber-300 shadow-[0_0_16px_rgba(251,191,36,0.8)] motion-safe:animate-pulse" : ""}`}>
            <span className="text-zinc-400">Set all {visible.length} shown:</span>
            {filter !== "needs_human_review" && <button type="button" data-medicare-bulk-set="needs_human_review" onClick={() => { bulk("needs_human_review"); startBulkPulse(); }} className="rounded-full bg-amber-400 text-black px-3 py-1 font-semibold">needs_human_review</button>}
            {filter !== "cleared_pattern_only" && <button type="button" data-medicare-bulk-set="cleared_pattern_only" onClick={() => { bulk("cleared_pattern_only"); startBulkPulse(); }} className="rounded-full bg-emerald-400 text-black px-3 py-1 font-semibold">cleared_pattern_only</button>}
            {filter !== "unreviewed" && <button type="button" data-medicare-bulk-set="unreviewed" onClick={() => { bulk("unreviewed"); startBulkPulse(); }} className="rounded-full border border-zinc-500 text-zinc-200 px-3 py-1">reset to unreviewed</button>}
          </div>
        ) : null;
      })()}
      <ul id="medicare-disposition-list" className="scroll-mt-24 space-y-1 text-xs font-mono text-zinc-300">
        {report.entries.map((e) => (
          <li key={e.item_id} id={medicareAnchorId("disposition", e.item_id)} onClick={() => setFocusId(e.item_id)} onFocus={() => setFocusId(e.item_id)} data-medicare-key-target={e.item_id === target ? "true" : undefined} data-key-pulsing={e.item_id === target && keyTargetPulse(keyPulseAt, keyPulseNow, target) ? "1" : undefined} data-medicare-filter-emphasis={rowFilterEmphasis(e, filter)} className={`scroll-mt-24 flex flex-wrap items-center gap-2 transition-opacity ${rowFilterEmphasis(e, filter) === "dim" ? "opacity-30" : rowFilterEmphasis(e, filter) === "match" ? "rounded ring-2 ring-white/70 px-2 py-1" : ""} ${e.item_id === highlight ? "rounded bg-emerald-500/15 border-l-4 border-emerald-400 px-2 py-1" : ""} ${e.item_id === target ? "outline outline-1 outline-sky-400 rounded" : ""}${e.item_id === target && keyTargetPulse(keyPulseAt, keyPulseNow, target) ? " rounded ring-4 ring-amber-300 shadow-[0_0_16px_rgba(251,191,36,0.8)] motion-safe:animate-pulse" : ""}`}>
            <span>{e.item_id}</span>
            <select
              aria-label={`Disposition for ${e.item_id}`}
              data-medicare-disposition={e.item_id}
              value={e.status}
              onChange={(ev) => { const v = ev.target.value; commit((d) => applyDisposition(d, e.item_id, v), `${e.provider_id ?? e.item_id} → ${v}`); }}
              className="bg-zinc-900 border border-zinc-700 rounded px-1 py-0.5"
            >
              {DISPOSITION_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
            <input
              key={`${e.item_id}:${e.note ?? ""}`}
              type="text"
              data-medicare-note={e.item_id}
              aria-label={`Reviewer note for ${e.item_id}`}
              defaultValue={e.note ?? ""}
              maxLength={DISPOSITION_NOTE_MAX}
              disabled={e.status === "unreviewed"}
              placeholder={e.status === "unreviewed" ? "set a status to add a note" : "reviewer note (optional, Enter to save)"}
              onKeyDown={(ev) => { if (ev.key === "Enter") (ev.target as HTMLInputElement).blur(); }}
              onFocus={() => startNotePulse(e.item_id)}
              data-pulsing={noteFocusPulse(notePulse?.at, notePulseNow, notePulse?.id, e.item_id) ? "1" : undefined}
              data-quick-note-pulsing={quickNotePulse(quickNotePulseState?.at, quickNotePulseNow, quickNotePulseState?.id, e.item_id) ? "1" : undefined}
              onBlur={(ev) => { const v = ev.target.value; if ((e.note ?? "") !== v.trim()) commit((d) => applyDispositionNote(d, e.item_id, v), `${e.provider_id ?? e.item_id} note`); }}
              className={`min-w-[12rem] flex-1 bg-zinc-900 border rounded px-2 py-0.5 font-sans ${e.note ? "border-sky-500 text-sky-100" : "border-zinc-700 text-zinc-300"} disabled:opacity-40${noteFocusPulse(notePulse?.at, notePulseNow, notePulse?.id, e.item_id) ? " ring-4 ring-amber-300 shadow-[0_0_16px_rgba(251,191,36,0.8)] motion-safe:animate-pulse" : ""}${quickNotePulse(quickNotePulseState?.at, quickNotePulseNow, quickNotePulseState?.id, e.item_id) ? " ring-4 ring-emerald-300 shadow-[0_0_16px_rgba(110,231,183,0.8)] motion-safe:animate-pulse" : ""}`}
            />
            {noteTemplates(e.status, e.kind).length > 0 && (
              <span data-medicare-note-templates={e.item_id} className="flex flex-wrap gap-1">
                {noteTemplates(e.status, e.kind).map((t) => (
                  <button key={t} type="button" data-medicare-note-template={t} title="Add this note"
                    onClick={(ev) => { ev.stopPropagation(); commit((d) => applyDispositionNote(d, e.item_id, appendNoteTemplate(e.note, t)), `${e.provider_id ?? e.item_id} note`); }}
                    className={`rounded-full border px-2 py-0.5 font-sans text-[11px] ${(e.note ?? "").includes(t) ? "border-sky-400 bg-sky-500 text-black" : "border-sky-700 text-sky-200 hover:bg-sky-500/20"}`}>
                    + {t}
                  </button>
                ))}
              </span>
            )}
          </li>
        ))}
      </ul>
      <p className="text-xs font-mono text-zinc-400 break-all" data-medicare-live-report-hash>
        report sha256 {report.report_hash} · {report.counts.unreviewed} unreviewed, {report.counts.needs_human_review} needs_human_review, {report.counts.cleared_pattern_only} cleared_pattern_only
      </p>
      <div className="flex flex-wrap items-center gap-3"><CopyLiveInvestigation report={report} />
      <button type="button" data-medicare-undo data-pulsing={undoPulsing ? "1" : undefined} disabled={!hist.past.length} onClick={() => { if (hist.past.length) startUndoPulse(); setHist(undoDisposition); }}
        className={`rounded-full border px-3 py-1 text-xs ${hist.past.length ? "border-sky-400 text-sky-200 hover:bg-sky-500/10" : "border-zinc-700 text-zinc-600"}${undoPulsing ? " ring-4 ring-amber-300 shadow-[0_0_16px_rgba(251,191,36,0.8)] motion-safe:animate-pulse" : ""}`}>
        ↶ Undo{hist.last_action ? `: ${hist.last_action}` : ""}{hist.past.length ? ` (${hist.past.length})` : ""}
      </button>
      <button type="button" data-medicare-redo data-pulsing={redoPulsing ? "1" : undefined} disabled={!(hist.future ?? []).length} onClick={() => { if ((hist.future ?? []).length) startRedoPulse(); setHist(redoDisposition); }}
        className={`rounded-full border px-3 py-1 text-xs ${(hist.future ?? []).length ? "border-sky-400 text-sky-200 hover:bg-sky-500/10" : "border-zinc-700 text-zinc-600"}${redoPulsing ? " ring-4 ring-amber-300 shadow-[0_0_16px_rgba(251,191,36,0.8)] motion-safe:animate-pulse" : ""}`}>
        ↷ Redo{(hist.future ?? []).length ? ` (${(hist.future ?? []).length})` : ""}
      </button>
      <button type="button" onClick={() => commit(() => ({}), "reset all")} className="text-xs underline text-zinc-400">Reset</button></div>
    </div>
  );
}
