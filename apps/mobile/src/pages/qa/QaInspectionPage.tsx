import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isAxiosError } from 'axios';
import type {
  ApiErrorResponse,
  ApiSuccessResponse,
  QaChecklistStatus,
  QaDefectCategory,
  QaEvidenceMetadata,
  QaInspectionDetail,
  QaSizeInspectionFormView,
} from '@erve/types';
import {
  calculatePpSampleOutcome,
  canStartQaInspection,
  qaChecklistChoices,
  qaInspectionAction,
  QA_CHECKLIST_ITEMS,
  qaChecklistItems,
} from '@erve/types';
import {
  ConfirmDialog,
  QualityChecklist,
  QualityChecklistRemark,
  QualityChecklistResult,
  QualityChecklistRow,
  QualityChoiceGroup,
  QualityExecutionActions,
  QualityExecutionHeader,
  QualityExecutionPageShell,
  QualityExecutionSection,
  qualityExecutionControlClass,
  qualityExecutionTextAreaClass,
} from '@erve/app-components';
import { Button } from '@erve/primitives';
import { apiClient } from '../../lib/api-client.js';
import { useAuth } from '../../auth/AuthContext.js';
import { QaEvidenceGalleryDialog } from '../../components/qa/QaEvidenceGalleryDialog.js';

type ChecklistEntry = { status: QaChecklistStatus | ''; remarks: string };
export type QaFormDraft = {
  sampleQuantity: string;
  accepted: string;
  rework: string;
  rejected: string;
  category: QaDefectCategory | '';
  other: string;
  notes: string;
  remarks: string;
  checklist: Record<string, ChecklistEntry>;
};
type Errors = Record<string, string>;
type SubmitMutationVariables = { url: string; method: 'post' | 'put'; body: object; key: string };
const categories: QaDefectCategory[] = [
  'STITCHING',
  'FABRIC',
  'PRINT_EMBROIDERY',
  'MEASUREMENT',
  'FINISHING',
  'PACKAGING',
  'OTHER',
];
const blank = (): QaFormDraft => ({
  sampleQuantity: '',
  accepted: '',
  rework: '',
  rejected: '',
  category: '',
  other: '',
  notes: '',
  remarks: '',
  checklist: {},
});
export function draftFrom(form: QaSizeInspectionFormView): QaFormDraft {
  return {
    sampleQuantity: form.sampleQuantity?.toString() ?? '',
    accepted: String(form.acceptedQuantity),
    rework: String(form.reworkQuantity),
    rejected: String(form.permanentlyRejectedQuantity),
    category: form.defectCategory ?? '',
    other: form.otherDefectDetails ?? '',
    notes: form.defectNotes ?? '',
    remarks: form.inspectionRemarks ?? '',
    checklist: Object.fromEntries(
      form.checklist.map((item) => [
        item.itemCode,
        { status: item.status ?? '', remarks: item.remarks ?? '' },
      ]),
    ),
  };
}
function requestKey(action: string, version: number) {
  return `mobile:${action}:${version}:${crypto.randomUUID()}`;
}
function apiMessage(error: unknown) {
  if (!isAxiosError<ApiErrorResponse>(error))
    return 'The request did not complete. You can safely retry.';
  const code = error.response?.data?.error?.code;
  if (code === 'STALE_VERSION' || code === 'CONFLICT')
    return 'This size inspection changed on another device.';
  if (code === 'UNAUTHORIZED') return 'Your session expired. Sign in again.';
  if (code === 'FORBIDDEN') return 'Your QA permission changed.';
  return error.response?.data?.error?.message ?? 'The request did not complete.';
}
export function validateDraft(
  draft: QaFormDraft,
  capacity: number,
  finalizing: boolean,
  evidenceCount: number,
  ppSample = false,
  items = QA_CHECKLIST_ITEMS,
): Errors {
  const errors: Errors = {};
  const integer = (value: string) => /^\d+$/.test(value);
  if (
    draft.sampleQuantity &&
    (!integer(draft.sampleQuantity) || Number(draft.sampleQuantity) > 2147483647)
  )
    errors.sampleQuantity = 'Sample quantity must be a non-negative whole number.';
  const values = ppSample ? [] : [draft.accepted, draft.rework, draft.rejected];
  if (!ppSample && values.some((value) => value && !integer(value)))
    errors.quantities = 'Quantities must be non-negative whole numbers.';
  const total = values.reduce((sum, value) => sum + (value ? Number(value) : 0), 0);
  if (!ppSample && !errors.quantities && total > capacity)
    errors.quantities = `Total cannot exceed ${capacity} available for this size.`;
  if (draft.category === 'OTHER' && !draft.other.trim())
    errors.other = 'Describe the other defect.';
  if (finalizing) {
    if (!draft.sampleQuantity) errors.sampleQuantity ??= 'Sample quantity is required to finalize.';
    if (
      items.some(
        (item) =>
          !draft.checklist[item.code]?.status ||
          (ppSample && draft.checklist[item.code]?.status === 'AVAILABLE'),
      )
    )
      errors.checklist = `Complete all ${items.length} checklist responses before finalizing.`;
    if (!ppSample && total === 0)
      errors.quantities ??= 'Record an inspection outcome before finalizing.';
    if (ppSample && evidenceCount === 0)
      errors.evidence = 'Evidence is required before a PP Sample can be finalized.';
    else if (!ppSample && Number(draft.rejected || 0) > 0 && evidenceCount === 0)
      errors.evidence = 'Permanent rejection requires evidence for this size.';
  }
  return errors;
}
function formPayload(
  draft: QaFormDraft,
  version: number,
  ppSample = false,
  items = QA_CHECKLIST_ITEMS,
) {
  const accepted = Number(draft.accepted || 0),
    rework = Number(draft.rework || 0),
    rejected = Number(draft.rejected || 0);
  return {
    expectedVersion: version,
    sampleQuantity: draft.sampleQuantity === '' ? null : Number(draft.sampleQuantity),
    inspectionRemarks: draft.remarks.trim() || null,
    checklist: items.map((item) => ({
      itemCode: item.code,
      status:
        ppSample && draft.checklist[item.code]?.status === 'AVAILABLE'
          ? null
          : draft.checklist[item.code]?.status || null,
      remarks: draft.checklist[item.code]?.remarks.trim() || null,
    })),
    ...(ppSample
      ? {}
      : {
          inspectedQuantity: accepted + rework + rejected,
          acceptedQuantity: accepted,
          reworkQuantity: rework,
          permanentlyRejectedQuantity: rejected,
        }),
    defectCategory: draft.category || null,
    otherDefectDetails: draft.category === 'OTHER' ? draft.other.trim() || null : null,
    defectNotes: draft.notes.trim() || null,
  };
}

export function QaInspectionPage() {
  const { user } = useAuth();
  const { id = '' } = useParams();
  const [params] = useSearchParams();
  return (
    <Inspection
      key={JSON.stringify([user?.id, id, params.get('sessionId'), params.get('formId')])}
      id={id}
      sessionId={params.get('sessionId')}
      formId={params.get('formId')}
    />
  );
}
function Inspection({
  id,
  sessionId,
  formId,
}: {
  id: string;
  sessionId: string | null;
  formId: string | null;
}) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const hasQaRole = Boolean(user?.roles.some((role) => role === 'QA_USER' || role === 'ADMIN'));
  const writing = useRef(false);
  const [pendingWrite, setPendingWrite] = useState(false);
  const [failedRequest, setFailedRequest] = useState<SubmitMutationVariables | null>(null);
  const [upload, setUpload] = useState<{ file: File; sessionId: string; formId: string; failed: boolean } | null>(null);
  const run = async (operation: () => Promise<void>) => {
    if (writing.current) return;
    writing.current = true;
    setPendingWrite(true);
    try {
      await operation();
    } finally {
      writing.current = false;
      setPendingWrite(false);
    }
  };
  const queryClient = useQueryClient();
  const storageKey = `erve:qa-form-drafts:${user?.id}:${id}`;
  const [drafts, setDrafts] = useState<Record<string, QaFormDraft & { baseVersion?: number }>>(
    () => {
      try {
        // Old drafts have no owner identity and cannot safely be attributed after sign-in.
        localStorage.removeItem(`erve:qa-form-drafts:${id}`);
        return user?.id ? JSON.parse(localStorage.getItem(storageKey) ?? '{}') : {};
      } catch {
        return {};
      }
    },
  );
  const [selectedId, setSelectedId] = useState('');
  const [errors, setErrors] = useState<Errors>({});
  const [serverIssues, setServerIssues] = useState<string[]>([]);
  const [staleForm, setStaleForm] = useState<string | null>(null);
  const [pendingFinalize, setPendingFinalize] = useState<SubmitMutationVariables | null>(null);
  // Read-only history evidence viewing state — deliberately separate from
  // `selectedId`/`drafts` above so opening a historical cycle's evidence
  // never touches the operational draft, selected size, or active session.
  const [viewingHistoryEvidence, setViewingHistoryEvidence] = useState<{
    evidence: QaEvidenceMetadata[];
    index: number;
    title: string;
  } | null>(null);
  const query = useQuery({
    queryKey: ['qa-detail', id],
    queryFn: async () =>
      (await apiClient.get<ApiSuccessResponse<QaInspectionDetail>>(`/qa/job-orders/${id}`)).data
        .data,
  });
  const detail = query.data;
  const activeJob = detail?.status !== 'CANCELLED';
  const canOperate = hasQaRole && activeJob;
  const editableSession = detail?.sessions.find((session) =>
    session.forms.some((form) => form.status === 'DRAFT' || form.status === 'REOPENED'),
  );
  const displayedSession =
    sessionId !== null
      ? detail?.sessions.find((session) => session.id === sessionId)
      : formId
        ? detail?.sessions.find((session) => session.forms.some((form) => form.id === formId))
        : (editableSession ?? detail?.sessions.at(-1));
  const forms = displayedSession?.forms ?? [];
  const selected =
    formId !== null
      ? forms.find((form) => form.id === formId)
      : (forms.find((form) => form.id === selectedId) ?? forms[0]);
  useEffect(() => {
    try { if (user?.id) localStorage.setItem(storageKey, JSON.stringify(drafts)); } catch { /* Storage may be unavailable; keep the in-memory draft. */ }
  }, [drafts, storageKey, user?.id]);
  const updateDetail = (data: QaInspectionDetail, formId?: string) => {
    queryClient.setQueryData(['qa-detail', id], data);
    void queryClient.invalidateQueries({ queryKey: ['qa-queue'] });
    if (formId)
      setDrafts((all) => {
        const next = { ...all };
        delete next[formId];
        return next;
      });
    setErrors({});
    setStaleForm(null);
    setFailedRequest(null);
  };
  const mutate = useMutation({
    onMutate: () => queryClient.getQueryCache().find({ queryKey: ['qa-detail', id], exact: true }),
    mutationFn: async ({ url, method, body, key }: SubmitMutationVariables) => {
      const headers = { 'Idempotency-Key': key };
      const response = url.endsWith('/inspections')
        ? await apiClient.post<ApiSuccessResponse<QaInspectionDetail>>(url, body, { headers })
        : await apiClient.request<ApiSuccessResponse<QaInspectionDetail>>({
            url,
            method,
            data: body,
            headers,
          });
      return response.data.data;
    },
    onSuccess: (data, variables, originalQuery) => {
      if (!originalQuery || originalQuery !== queryClient.getQueryCache().find({ queryKey: ['qa-detail', id], exact: true })) return;
      setPendingFinalize(null);
      updateDetail(data, variables.url.split('/forms/')[1]?.split('/')[0]);
    },
    onError: (error, request, originalQuery) => {
      if (!originalQuery || originalQuery !== queryClient.getQueryCache().find({ queryKey: ['qa-detail', id], exact: true })) return;
      setPendingFinalize(null);
      const api = isAxiosError<ApiErrorResponse>(error) ? error.response?.data?.error : undefined;
      if (api?.code === 'STALE_VERSION' || api?.code === 'CONFLICT') {
        setStaleForm(selected?.id ?? null);
        void query.refetch();
      }
      setFailedRequest(
        !isAxiosError(error) || !error.response || error.response.status >= 500 ? request : null,
      );
      const issues =
        (
          api?.details as
            | {
                issues?: Array<{
                  qaSizeInspectionFormId?: string;
                  jobOrderLineSizeId?: string;
                  field?: string;
                  path?: Array<string | number>;
                  message?: string;
                }>;
              }
            | undefined
        )?.issues ?? [];
      const own: Errors = {};
      const other: string[] = [];
      for (const issue of issues) {
        const form = forms.find(
          (candidate) =>
            candidate.id === issue.qaSizeInspectionFormId ||
            candidate.jobOrderLineSizeId === issue.jobOrderLineSizeId,
        );
        const raw = issue.field ?? issue.path?.map(String).join('.') ?? 'form';
        const target = [
          'acceptedQuantity',
          'reworkQuantity',
          'permanentlyRejectedQuantity',
          'inspectedQuantity',
        ].includes(raw)
          ? 'quantities'
          : raw === 'otherDefectDetails'
            ? 'other'
            : raw.startsWith('checklist')
              ? 'checklist'
              : raw;
        const text = issue.message ?? 'Invalid value';
        if (form && form.id !== selected?.id) other.push(`Size ${form.sizeLabel} — ${text}`);
        else own[target] = text;
      }
      setErrors(own);
      setServerIssues(other);
    },
  });
  const send = (variables: SubmitMutationVariables) =>
    void run(async () => {
      const reopening = variables.url.endsWith('/reopen');
      if (!activeJob) return;
      if (reopening ? !user?.roles.some(role=>role==='ADMIN' || role==='MERCHANDISER') : !canOperate) return;
      try {
        await mutate.mutateAsync(variables);
      } catch {
        /* The mutation renders its error and preserves the exact request. */
      }
    });
  if (query.isLoading)
    return (
      <main className="p-5" role="status">
        Loading inspection…
      </main>
    );
  if (
    !detail ||
    (isAxiosError(query.error) && [401, 403, 404].includes(query.error.response?.status ?? 0))
  )
    return (
      <main className="p-5" role="alert">
        <p>{apiMessage(query.error)}</p>
        <button onClick={() => void query.refetch()}>Reload</button>
      </main>
    );
  if ((sessionId !== null || formId !== null) && (!displayedSession || !selected))
    return <main role="alert">The requested inspection cycle or size form is unavailable.</main>;
  const stored = canOperate && selected ? drafts[selected.id] : undefined;
  const baseline = selected ? draftFrom(selected) : blank();
  const ppSample = displayedSession?.processFlowPpSample ?? null;
  const editableDraft = canOperate && stored ? stored : baseline;
  const draft = ppSample
    ? { ...editableDraft, sampleQuantity: String(ppSample.sampleQuantity) }
    : editableDraft;
  const baseVersion = stored ? stored.baseVersion : selected?.version;
  const stale = Boolean(
    selected && (staleForm === selected.id || (stored && baseVersion !== selected.version)),
  );
  const hasEdits = (form: QaSizeInspectionFormView) => {
    const saved = drafts[form.id];
    return (
      saved &&
      JSON.stringify({ ...saved, baseVersion: undefined }) !== JSON.stringify(draftFrom(form))
    );
  };
  const dirty = canOperate && detail.sessions.some((session) => session.forms.some(hasEdits));
  const blocked = pendingWrite || Boolean(upload || failedRequest);
  const evidenceTarget = { sessionId: displayedSession?.id ?? '', formId: selected?.id ?? '' };
  const uploadEvidence = (file: File, target = evidenceTarget) =>
    void run(async () => {
      if (!selected || !displayedSession || !canOperate || stale ||
        target.sessionId !== displayedSession.id || target.formId !== selected.id ||
        displayedSession.id !== editableSession?.id || selected.status === 'FINALIZED') return;
      setUpload({ file, ...target, failed: false });
      const body = new FormData();
      body.append('image', file);
      body.append('inspectionLineId', target.formId);
      try {
        await apiClient.post(`/qa/inspections/${target.sessionId}/evidence`, body);
        setUpload(null);
        await query.refetch();
      } catch {
        setUpload({ file, ...target, failed: true });
      }
    });
  const line =
    selected &&
    detail.lines.find((item) => item.jobOrderLineSizeId === selected.jobOrderLineSizeId);
  const rework =
    selected && detail.reworkTasks.find((task) => task.id === selected.sourceReworkTaskId);
  const capacity =
    ppSample?.sampleQuantity ?? rework?.assignedQuantity ?? line?.availableToInspect ?? 0;
  const evidence = selected
    ? (displayedSession?.evidence.filter((item) => item.inspectionLineId === selected.id) ?? [])
    : [];
  const checklistItems = qaChecklistItems(selected?.checklist ?? []);
  const choices = qaChecklistChoices(Boolean(ppSample));
  const incompleteItems = checklistItems.filter(
    (item) => !choices.some((choice) => choice.value === draft.checklist[item.code]?.status),
  );
  const readonly =
    !canOperate || displayedSession?.id !== editableSession?.id || selected?.status === 'FINALIZED';
  // DEMO-005: the PP Sample result is calculated from the checklist, never
  // chosen manually — any explicit No fails it, N/A and Yes never do.
  const calculatedPpSampleDecision = ppSample
    ? calculatePpSampleOutcome(
        checklistItems.map((item) => ({ status: draft.checklist[item.code]?.status || null })),
      )
    : null;
  const change = (patch: Partial<QaFormDraft>) =>
    selected &&
    !readonly &&
    !blocked &&
    !writing.current &&
    !stale &&
    setDrafts((all) => {
      const updated = { ...draft, ...patch, baseVersion: selected.version };
      const next = { ...all, [selected.id]: updated };
      if (JSON.stringify({ ...updated, baseVersion: undefined }) === JSON.stringify(baseline))
        delete next[selected.id];
      return next;
    });
  const submit = (finalizing: boolean) => {
    if (!selected || !editableSession || readonly || blocked || writing.current || stale) return;
    const next = validateDraft(
      draft,
      capacity,
      finalizing,
      evidence.length,
      Boolean(ppSample),
      checklistItems,
    );
    setErrors(next);
    setServerIssues([]);
    if (Object.keys(next).length) return;
    const variables: SubmitMutationVariables = {
      url: `/qa/inspections/${editableSession.id}/forms/${selected.id}${finalizing ? '/finalize' : ''}`,
      method: finalizing ? 'post' : 'put',
      body: finalizing
        ? { expectedVersion: selected.version }
        : formPayload(draft, selected.version, Boolean(ppSample), checklistItems),
      key: requestKey(finalizing ? 'finalize' : 'save', selected.version),
    };
    if (finalizing && ppSample && !hasEdits(selected)) {
      setPendingFinalize(variables);
      return;
    }
    if (finalizing && hasEdits(selected)) {
      setErrors({ form: 'Save the size form before finalizing your changes.' });
      return;
    }
    send(variables);
  };
  const canReopen = Boolean(
    !ppSample &&
    activeJob && detail.status !== 'QA_APPROVED' &&
    user?.roles.some((role) => role === 'ADMIN' || role === 'MERCHANDISER'),
  );
  const content = (
    <div
      className="space-y-5"
      data-transaction-dirty={Boolean(dirty || upload || pendingWrite || failedRequest)}
    >
      {!ppSample ? <Link to="/qa">← QA queue</Link> : null}
      {ppSample && displayedSession ? (
        <QualityExecutionHeader
          title="PP Sample Checklist"
          formName="PP Sample form"
          attemptNumber={displayedSession.cycleNumber}
          status={displayedSession.status}
          context={detail.factory.name}
        />
      ) : (
        <section className="rounded-xl border border-border bg-surface p-4">
          <p className="text-sm">{detail.factory.name}</p>
          <h1 className="text-2xl font-semibold">{detail.jobOrderNumber}</h1>
          <p>
            {detail.status.replaceAll('_', ' ')} · Version {detail.version}
          </p>
        </section>
      )}
      {mutate.isError && (
        <section role="alert" className="rounded border border-danger/40 p-3">
          <p>{apiMessage(mutate.error)}</p>
        </section>
      )}
      {query.isRefetchError && (
        <p role="alert">
          Refresh failed. Your input is retained.{' '}
          <button onClick={() => void query.refetch()}>Retry refresh</button>
        </p>
      )}
      {stale && selected && (
        <section role="alert">
          <p>
            This size inspection changed. Saved version {selected.version}. Your local edits are
            retained.
          </p>
          {stored && (
            <details>
              <summary>Compare saved size form</summary>
              <pre className="whitespace-pre-wrap break-words">
                {JSON.stringify(baseline, null, 2)}
              </pre>
            </details>
          )}
          <button
            disabled={pendingWrite}
            onClick={() =>
              void run(async () => {
                const refreshed = await query.refetch();
                if (refreshed.isError) return;
                setDrafts((all) => {
                  const next = { ...all };
                  delete next[selected.id];
                  return next;
                });
                setStaleForm(null);
                setErrors({});
                mutate.reset();
              })
            }
          >
            {stored
              ? 'Discard local edits and reload latest size inspection'
              : 'Reload latest size inspection'}
          </button>
        </section>
      )}
      {activeJob && failedRequest && (canOperate || (failedRequest.url.endsWith('/reopen') && canReopen)) && (
        <section role="alert">
          The write could not be confirmed.
          <button disabled={pendingWrite} onClick={() => send(failedRequest)}>
            Retry exact request
          </button>
          <button disabled={pendingWrite} onClick={() => setFailedRequest(null)}>
            Return to draft
          </button>
        </section>
      )}
      {sessionId === null &&
        formId === null &&
        !ppSample &&
        !editableSession &&
        canOperate &&
        canStartQaInspection(detail.status) && (
          <button
            className="min-h-12 w-full rounded-lg bg-primary text-primary-foreground"
            disabled={blocked}
            onClick={() => {
              const request = {
                url: `/qa/job-orders/${id}/inspections`,
                method: 'post' as const,
                body: {
                  expectedVersion: detail.version,
                  sourceReworkTaskIds: detail.reworkTasks
                    .filter((t) => t.status === 'READY_FOR_REINSPECTION')
                    .map((t) => t.id),
                },
                key: requestKey('start', detail.version),
              };
              send(request);
            }}
          >
            {qaInspectionAction(detail.status) === 'REINSPECTION'
              ? 'Start reinspection'
              : 'Start inspection'}
          </button>
        )}
      {displayedSession && selected && (
        <>
          <section className="rounded-xl border border-border bg-surface p-4">
            <p>
              Cycle {displayedSession.cycleNumber}
              {displayedSession.cycleNumber > 1 ? ' · Reinspection' : ''}
            </p>
            {!ppSample && (
              <nav aria-label="Size inspection forms" className="mt-3 flex flex-wrap gap-2">
                {forms.map((form) => (
                  <button
                    key={form.id}
                    disabled={blocked || Boolean(formId)}
                    aria-pressed={form.id === selected.id}
                    onClick={() => {
                      setSelectedId(form.id);
                      setErrors({});
                      setServerIssues([]);
                    }}
                    className="rounded border px-3 py-2"
                  >
                    Size {form.sizeLabel}
                    <span className="block text-xs">{form.status}</span>
                  </button>
                ))}
              </nav>
            )}
          </section>
          <QualityExecutionSection
            title={`Size ${selected.sizeLabel} · ${selected.status}`}
            description={
              ppSample
                ? `${selected.styleNumber} · ${selected.styleName} · ${detail.factory.name}`
                : `${selected.styleNumber} · prepared ${selected.preparedQuantity} · inspectable ${capacity}`
            }
          >
            <label>
              Sample quantity
              <input
                className={qualityExecutionControlClass}
                aria-label="Sample quantity"
                disabled={readonly || blocked || stale || Boolean(ppSample)}
                type="text"
                inputMode="numeric"
                value={ppSample?.sampleQuantity ?? draft.sampleQuantity}
                onChange={(event) => change({ sampleQuantity: event.target.value })}
              />
            </label>
            {errors.sampleQuantity && <p role="alert">{errors.sampleQuantity}</p>}
            <details open>
              <summary className="cursor-pointer py-2 font-semibold">
                Checklist ({checklistItems.length} items)
              </summary>
              <p role="status">
                {checklistItems.length - incompleteItems.length} of {checklistItems.length}{' '}
                checklist responses complete
              </p>
              {!readonly && incompleteItems[0] && (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    document.getElementById(`qa-check-${incompleteItems[0]!.code}`)?.focus();
                  }}
                >
                  Find incomplete response
                </Button>
              )}
              {!readonly && ppSample && !evidence.length && (
                <Button
                  type="button"
                  variant="secondary"
                  onClick={() => {
                    document.getElementById('size-form-evidence')?.focus();
                  }}
                >
                  Find required evidence
                </Button>
              )}
              <QualityChecklist supplementaryHeading="Remarks">
                {checklistItems.map((item) => {
                  const check = draft.checklist[item.code] ?? { status: '', remarks: '' };
                  return (
                    <QualityChecklistRow
                      key={item.code}
                      label={item.label}
                      required
                      control={
                        readonly ? (
                          <QualityChecklistResult
                            label={`${item.label} response`}
                            choices={choices}
                            value={check.status}
                          />
                        ) : (
                          <QualityChoiceGroup
                            disabled={blocked || stale}
                            id={`qa-check-${item.code}`}
                            label={`${item.label} response`}
                            choices={choices}
                            value={check.status}
                            required
                            onChange={(value) =>
                              change({
                                checklist: {
                                  ...draft.checklist,
                                  [item.code]: {
                                    ...check,
                                    status: value as QaChecklistStatus,
                                  },
                                },
                              })
                            }
                          />
                        )
                      }
                      supplementary={
                        readonly ? (
                          <QualityChecklistRemark value={check.remarks} />
                        ) : (
                          <textarea
                            className={`${qualityExecutionTextAreaClass} min-h-10`}
                            aria-label={`${item.label} remarks`}
                            placeholder="Checklist-row remarks"
                            value={check.remarks}
                            onChange={(event) =>
                              change({
                                checklist: {
                                  ...draft.checklist,
                                  [item.code]: { ...check, remarks: event.target.value },
                                },
                              })
                            }
                          />
                        )
                      }
                    />
                  );
                })}
              </QualityChecklist>
            </details>
            {errors.checklist && <p role="alert">{errors.checklist}</p>}
            <label>
              Inspection remarks
              <textarea
                className={qualityExecutionTextAreaClass}
                aria-label="Inspection remarks"
                disabled={readonly || blocked || stale}
                value={draft.remarks}
                onChange={(event) => change({ remarks: event.target.value })}
              />
            </label>
            {!ppSample && (
              <section>
                <h3>Size-specific quantities</h3>
                {(['accepted', 'rework', 'rejected'] as const).map((field) => (
                  <label key={field}>
                    {field}
                    <input
                      className={qualityExecutionControlClass}
                      aria-label={`${selected.sizeLabel} ${field}`}
                      disabled={readonly || blocked || stale}
                      inputMode="numeric"
                      value={draft[field]}
                      onChange={(event) =>
                        change({ [field]: event.target.value } as Partial<QaFormDraft>)
                      }
                    />
                  </label>
                ))}
                {errors.quantities && <p role="alert">{errors.quantities}</p>}
              </section>
            )}
            <details open>
              <summary className="cursor-pointer py-2 font-semibold">Defect information</summary>
              <select
                className={qualityExecutionControlClass}
                aria-label="Defect category"
                disabled={readonly || blocked || stale}
                value={draft.category}
                onChange={(event) =>
                  change({
                    category: event.target.value as QaDefectCategory | '',
                    other: event.target.value === 'OTHER' ? draft.other : '',
                  })
                }
              >
                <option value="">No defect category</option>
                {categories.map((category) => (
                  <option key={category} value={category}>
                    {category.replaceAll('_', ' ')}
                  </option>
                ))}
              </select>
              {draft.category === 'OTHER' && (
                <textarea
                  className={qualityExecutionTextAreaClass}
                  aria-label="Other defect details"
                  disabled={readonly || blocked || stale}
                  value={draft.other}
                  onChange={(event) => change({ other: event.target.value })}
                />
              )}
              {errors.other && <p role="alert">{errors.other}</p>}
              <textarea
                className={qualityExecutionTextAreaClass}
                aria-label="Defect notes"
                disabled={readonly || blocked || stale}
                value={draft.notes}
                onChange={(event) => change({ notes: event.target.value })}
              />
            </details>
            <section>
              <h3>Evidence for size {selected.sizeLabel}</h3>
              {evidence.length ? (
                evidence.map((item) => <p key={item.id}>{item.fileName}</p>)
              ) : (
                <p>No evidence attached to this size.</p>
              )}
              {!readonly && (
                <input
                  aria-label={`Upload evidence for size ${selected.sizeLabel}`}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  id="size-form-evidence"
                  capture="environment"
                  disabled={blocked || stale}
                  onChange={(event) => {
                    const file = event.target.files?.[0];
                    event.target.value = '';
                    if (file) uploadEvidence(file);
                  }}
                />
              )}
              {upload && (
                <div role="status">
                  {upload.failed ? 'Upload failed' : 'Uploading'} · {upload.file.name}
                  {upload.failed && (
                    <>
                      <Button
                        onClick={() => uploadEvidence(upload.file, upload)}
                        disabled={pendingWrite || stale || readonly ||
                          upload.sessionId !== evidenceTarget.sessionId || upload.formId !== evidenceTarget.formId}
                      >
                        Retry evidence
                      </Button>
                      <Button variant="ghost" onClick={() => setUpload(null)}>
                        Discard pending evidence
                      </Button>
                    </>
                  )}
                </div>
              )}
              {errors.evidence && <p role="alert">{errors.evidence}</p>}
            </section>
            {ppSample && (
              <section>
                <h3>PP Sample Result</h3>
                <p>
                  Calculated automatically from the checklist responses; it cannot be overridden.
                </p>
                <QualityChecklistResult
                  label="PP Sample result"
                  value={ppSample.decision ?? calculatedPpSampleDecision ?? ''}
                  choices={[
                    { value: 'PASS', label: 'PASS' },
                    { value: 'FAIL', label: 'FAIL' },
                  ]}
                />
              </section>
            )}
            {errors.form && <p role="alert">{errors.form}</p>}
            {serverIssues.map((issue) => (
              <p role="alert" key={issue}>
                {issue}
              </p>
            ))}
            <QualityExecutionActions>
              {!readonly && (
                <>
                  <Button
                    variant="secondary"
                    onClick={() => submit(false)}
                    disabled={blocked || stale}
                  >
                    Save size form
                  </Button>
                  <Button onClick={() => submit(true)} disabled={blocked || stale}>
                    Finalize size {selected.sizeLabel}
                  </Button>
                </>
              )}
              {selected.status === 'FINALIZED' && canReopen && (
                <Button
                  disabled={blocked || stale}
                  onClick={() => {
                    const reason = window.prompt(`Reason for reopening size ${selected.sizeLabel}`);
                    if (reason?.trim())
                      send({
                        url: `/qa/inspections/${displayedSession.id}/forms/${selected.id}/reopen`,
                        method: 'post',
                        body: { expectedVersion: selected.version, reason: reason.trim() },
                        key: requestKey('reopen', selected.version),
                      });
                  }}
                >
                  Reopen size
                </Button>
              )}
            </QualityExecutionActions>
          </QualityExecutionSection>
        </>
      )}
      <QualityExecutionSection title="Inspection history">
        {detail.sessions.length === 0 ? <p>No inspection history available.</p> : null}
        {detail.sessions.map((session) => (
          <article key={session.id} className="border-b border-border-subtle py-2 last:border-b-0">
            <p className="text-sm font-semibold">
              Cycle {session.cycleNumber}
              {session.cycleNumber > 1 ? ' · Reinspection' : ''}
              {session.id === displayedSession?.id ? ' · Current' : ''}
            </p>
            <p className="text-xs text-muted-foreground">
              {session.inspector.name} ·{' '}
              {session.finalizedAt ? new Date(session.finalizedAt).toLocaleDateString() : 'Draft'}
            </p>
            {session.forms.map((form) => {
              const formEvidence = session.evidence.filter(
                (item) => item.inspectionLineId === form.id,
              );
              return (
                <div key={form.id} className="mt-1 min-w-0">
                  <p className="text-sm text-muted-foreground">
                    {session.processFlowPpSample
                      ? `Size ${form.sizeLabel} · ${form.styleNumber} · sample quantity ${session.processFlowPpSample.sampleQuantity} · decision ${session.processFlowPpSample.decision ?? 'pending'} · ${form.status}`
                      : `Size ${form.sizeLabel} · ${form.status} · accepted ${form.acceptedQuantity}, rework ${form.reworkQuantity}, rejected ${form.permanentlyRejectedQuantity}`}
                  </p>
                  {session.processFlowPpSample ? (
                    <div className="mt-1">
                      <QualityChecklist supplementaryHeading="Remarks">
                        {form.checklist.map((item) => {
                          const label =
                            item.label ??
                            QA_CHECKLIST_ITEMS.find(
                              (definition) => definition.code === item.itemCode,
                            )?.label ??
                            item.itemCode.replaceAll('_', ' ');
                          return (
                            <QualityChecklistRow
                              key={item.itemCode}
                              label={label}
                              required
                              control={
                                <QualityChecklistResult
                                  label={`${label} response`}
                                  choices={qaChecklistChoices(true)}
                                  value={item.status ?? ''}
                                />
                              }
                              supplementary={<QualityChecklistRemark value={item.remarks} />}
                            />
                          );
                        })}
                      </QualityChecklist>
                    </div>
                  ) : null}
                  {form.inspectionRemarks ? (
                    <p className="mt-1 text-sm">
                      <span className="font-medium">Inspection remarks:</span>{' '}
                      {form.inspectionRemarks}
                    </p>
                  ) : null}
                  <div className="mt-1">
                    <p className="text-xs font-medium text-muted-foreground">Evidence</p>
                    {formEvidence.length ? (
                      <ul className="mt-1 space-y-1">
                        {formEvidence.map((item, index) => (
                          <li key={item.id}>
                            <button
                              type="button"
                              className="text-sm font-medium text-primary underline"
                              onClick={() =>
                                setViewingHistoryEvidence({
                                  evidence: formEvidence,
                                  index,
                                  title: `${form.styleNumber} · Size ${form.sizeLabel} · Cycle ${session.cycleNumber}`,
                                })
                              }
                            >
                              {item.fileName}
                            </button>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="text-sm text-muted-foreground">
                        No evidence attached to this inspection.
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
            {(() => {
              // qa-evidence.service.ts allows evidence with no
              // inspectionLineId (session-level, not tied to any one size)
              // — shown separately, never folded into an arbitrary size.
              const sessionLevelEvidence = session.evidence.filter(
                (item) => item.inspectionLineId === null,
              );
              if (sessionLevelEvidence.length === 0) return null;
              return (
                <div className="mt-1">
                  <p className="text-xs font-medium text-muted-foreground">Cycle evidence</p>
                  <ul className="mt-1 space-y-1">
                    {sessionLevelEvidence.map((item, index) => (
                      <li key={item.id}>
                        <button
                          type="button"
                          className="text-sm font-medium text-primary underline"
                          onClick={() =>
                            setViewingHistoryEvidence({
                              evidence: sessionLevelEvidence,
                              index,
                              title: `Cycle ${session.cycleNumber} evidence`,
                            })
                          }
                        >
                          {item.fileName}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              );
            })()}
          </article>
        ))}
      </QualityExecutionSection>
      <QaEvidenceGalleryDialog
        evidence={viewingHistoryEvidence?.evidence ?? []}
        open={viewingHistoryEvidence !== null}
        initialIndex={viewingHistoryEvidence?.index ?? 0}
        onOpenChange={(open) => {
          if (!open) setViewingHistoryEvidence(null);
        }}
        title={viewingHistoryEvidence?.title}
      />
      <ConfirmDialog
        open={pendingFinalize !== null}
        onOpenChange={(open) => {
          if (!open) setPendingFinalize(null);
        }}
        title={`Finalize this inspection as ${calculatedPpSampleDecision}?`}
        confirmLabel="Yes, finalize"
        loading={mutate.isPending}
        onConfirm={() => {
          if (!pendingFinalize || blocked || stale || readonly || !selected) return;
          if (hasEdits(selected)) {
            setPendingFinalize(null);
            setErrors({ form: 'Save the size form before finalizing your changes.' });
            return;
          }
          send(pendingFinalize);
        }}
      />
    </div>
  );
  return ppSample ? (
    <QualityExecutionPageShell
      jobOrderId={detail.id}
      jobOrderNumber={detail.jobOrderNumber}
      onNavigateBack={() => navigate(`/job-orders/${detail.id}`)}
    >
      {content}
    </QualityExecutionPageShell>
  ) : (
    <main className="min-h-full bg-background px-4 py-5">{content}</main>
  );
}
