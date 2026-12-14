import forms from './quality-forms.json' with { type: 'json' };
import { page } from './distributor-fixtures.mjs';

export const jobId = 'phase2c-fixture';
const primaryStyle = {
  ...forms.ppm.primaryStyle,
  style: {
    ...forms.ppm.primaryStyle.style,
    primaryImage: { id: 'fixture-image', updatedAt: '2026-01-01T00:00:00Z' },
  },
};
const factory = { id: 'fixture-factory', code: 'FIX', name: 'Fixture Factory' };
const stage = {
  id: 'finishing',
  processFlowVersionStageId: 'flow-finishing',
  stageSequence: 1,
  stageNameSnapshot: 'FINISHING',
  status: 'IN_PROGRESS',
  completedBy: null,
  completedAt: null,
  remarks: null,
};
const display = { code: 'IN_PROGRESS', label: 'Finishing in progress', tone: 'info' };

function qaActivity(form) {
  return {
    processFlowVersionStageId: form.processFlowActivityId,
    sequence: 2,
    name: form.activityName,
    status: 'AVAILABLE',
    eligible: true,
    qualityForm: {
      ...form.qualityForm,
      executionScope: form.qualityForm.code === 'PP_SAMPLE' ? 'SIZE' : 'JOB_ORDER',
    },
    qualityFormVersion: { versionNumber: form.qualityForm.versionNumber },
    executionMode: 'IN_PROCESS',
    executionMultiplicity: 'SINGLE',
    execution: null,
    executionHistory: [],
    coverage: null,
  };
}

export function factoryQaFixtures() {
  const job = {
    id: jobId,
    jobOrderNumber: 'FIXTURE ONLY',
    status: 'IN_PRODUCTION',
    version: 100,
    factory,
    primaryStyle,
    unitPrice: 100,
    orderedQuantityTotal: 30,
    preparedQuantityTotal: 10,
    operationalState: {
      lifecycleContext: { code: 'IN_PRODUCTION', label: 'In Production', tone: 'info' },
      productionState: display,
      qualityState: null,
      primaryDisplayState: display,
    },
    factoryConfirmationStatus: 'CONFIRMED',
    factoryActionEligibility: { confirm: false, production: true },
    processFlowVersion: {
      id: 'fixture-flow-version',
      versionNumber: 1,
      processFlow: { id: 'fixture-flow', code: 'FIX', name: 'Fixture Flow' },
    },
    lines: [
      {
        id: 'fixture-line',
        styleId: primaryStyle.style.id,
        styleNumber: primaryStyle.style.styleNumber,
        styleName: primaryStyle.style.styleName,
        orderedQuantityTotal: 30,
        preparedQuantityTotal: 10,
        sizes: [
          {
            id: 'fixture-size',
            sizeId: 'm',
            sizeCode: 'M',
            sizeLabel: 'M',
            orderedQuantity: 30,
            preparedQuantity: 10,
            varianceQuantity: -20,
          },
        ],
      },
    ],
    preparedQuantityEntry: {
      available: true,
      processFlowActivityId: 'fixture-final-activity',
      associatedProductionActivity: null,
    },
    stages: [stage],
    acknowledgements: [],
    reworkTasks: [],
    qualityActivities: [
      qaActivity(forms.ppm),
      qaActivity({
        processFlowActivityId: 'fixture-sample-activity',
        activityName: 'PP Sample Approval',
        qualityForm: { code: 'PP_SAMPLE', versionNumber: 1 },
      }),
    ],
  };
  const confirmation = {
    ...job,
    id: 'fixture-confirmation',
    jobOrderNumber: 'FIXTURE AWAITING CONFIRMATION',
    status: 'SENT_TO_FACTORY',
    factoryConfirmationStatus: 'PENDING',
    factoryActionEligibility: { confirm: true, production: false },
    disclaimerText: 'Synthetic commercial terms.',
    disclaimerRevision: 1,
    stages: [],
    qualityActivities: [],
    preparedQuantityEntry: { ...job.preparedQuantityEntry, available: false },
  };
  const calls = [];
  const state = { calls, factoryMode: 'fail', releaseSave: null };
  const success = (data) => ({ data });
  const failure = (status, code, message) => ({ status, error: { code, message } });
  const saveQuantity = (quantity) => {
    job.version++;
    job.lines[0].sizes[0].preparedQuantity = quantity;
    job.lines[0].sizes[0].varianceQuantity = quantity - job.lines[0].sizes[0].orderedQuantity;
    job.lines[0].preparedQuantityTotal = quantity;
    job.preparedQuantityTotal = quantity;
    return success(job);
  };

  async function respond(method, path, params, request) {
    if (method === 'GET') {
      if (path === '/job-orders/assigned-tasks') {
        const task = {
          ...job,
          actionRequired: true,
          nextAction: { label: 'Complete FINISHING', section: 'production' },
        };
        if (params.get('search') === 'NO-MATCH') return success(page([]));
        if (params.get('status') === 'SENT_TO_FACTORY') return success(page([confirmation]));
        if (params.get('scope') === 'HISTORY')
          return success(
            page([
              {
                ...task,
                id: 'fixture-history',
                jobOrderNumber: 'FIXTURE HISTORY',
                status: 'CLOSED',
              },
            ]),
          );
        if (params.get('cursor') === 'next-task') return success(page([task]));
        return success(
          page(
            [{ ...task, id: 'fixture-first', jobOrderNumber: 'FIXTURE FIRST TASK' }],
            'next-task',
          ),
        );
      }
      if (path === '/job-orders/quality-work' || path === '/job-orders/quality-visibility') {
        const formCode = params.get('formCode');
        const items = job.qualityActivities
          .filter(
            (activity) =>
              (!formCode || activity.qualityForm.code === formCode) &&
              (!params.has('status') || params.get('status') === activity.status) &&
              !params.has('conflict'),
          )
          .map((activity) => ({
            jobOrderId: job.id,
            jobOrderNumber: job.jobOrderNumber,
            factory,
            primaryStyle,
            activity,
          }));
        return success(page(items));
      }
      if (path === '/job-orders/fixture-confirmation') return success(confirmation);
      if (path === '/job-orders/' + jobId) return success(job);
      if (path === '/qa/job-orders/' + jobId) return success(forms.sample);
      const form = [forms.ppm, forms.inline, forms.final].find(
        (form) => path === '/quality-executions/' + form.id,
      );
      if (form) return success(form);
    }
    if (
      method === 'POST' &&
      path === '/job-orders/' + jobId + '/actions/update-prepared-quantity'
    ) {
      const body = await readJson(request);
      calls.push({ body, key: request.headers['idempotency-key'] });
      if (state.factoryMode === 'fail')
        return failure(503, 'UNAVAILABLE', 'Fixture service unavailable. Input retained.');
      if (state.factoryMode === 'stale') {
        saveQuantity(25);
        return failure(409, 'STALE_VERSION', 'Fixture changed');
      }
      if (state.factoryMode === 'pending')
        await new Promise((resolve) => {
          state.releaseSave = resolve;
        });
      return saveQuantity(body.sizes[0].preparedQuantity);
    }
    if (method === 'PUT' && path === '/quality-executions/fixture-ppm')
      return failure(503, 'UNAVAILABLE', 'Fixture save unavailable. Your input is retained.');
  }

  return { state, respond };
}

export async function readJson(request) {
  let body = '';
  for await (const chunk of request) {
    body += chunk;
    if (body.length > 65536) throw new Error('Fixture request exceeds 64 KiB');
  }
  return JSON.parse(body);
}
