import { expect, it } from 'vitest';
import type { JobOrderDetail, JobOrderQualityActivity } from '@erve/types';
import { getFactoryWorkflow } from '@erve/shared';
const gate = (id: string, status: string, requirement = 'FINALIZED') =>
  ({
    processFlowVersionStageId: id,
    sequence: 1,
    name: id,
    status,
    executionMode: 'SEQUENTIAL_GATE',
    gateSatisfactionRequirement: requirement,
    executionHistory: [],
  }) as unknown as JobOrderQualityActivity;
const job = (overrides: Partial<JobOrderDetail> = {}) =>
  ({
    status: 'IN_PRODUCTION',
    factoryConfirmationStatus: 'CONFIRMED',
    qualityActivities: [],
    stages: [
      {
        id: 'cut',
        processFlowVersionStageId: 'flow-cut',
        stageSequence: 3,
        stageNameSnapshot: 'Cutting',
        status: 'NOT_STARTED',
      },
    ],
    ...overrides,
  }) as unknown as JobOrderDetail;
it('keeps PP Sample and PPM independent and does not block on future gates', () => {
  expect(
    getFactoryWorkflow(
      job({ qualityActivities: [gate('Sample', 'AVAILABLE'), gate('PPM', 'COMPLETED')] }),
    ).canStart,
  ).toBe(false);
  expect(
    getFactoryWorkflow(
      job({ qualityActivities: [gate('Sample', 'COMPLETED'), gate('PPM', 'AVAILABLE')] }),
    ).canStart,
  ).toBe(false);
  expect(
    getFactoryWorkflow(
      job({ qualityActivities: [{ ...gate('future', 'AVAILABLE'), sequence: 9 }] }),
    ).canStart,
  ).toBe(true);
});
it('uses an effective finalized gate result even when a newer repeat is open', () => {
  const sample = {
    ...gate('Sample', 'IN_PROGRESS', 'OUTCOME_PASS'),
    executionHistory: [{ status: 'FINALIZED', outcome: 'PASS' }],
  } as JobOrderQualityActivity;
  expect(getFactoryWorkflow(job({ qualityActivities: [sample] })).canStart).toBe(true);
});
it('keeps Inline QA completion locked until the effective execution passes', () => {
  const sewing = {
    id: 'sew',
    processFlowVersionStageId: 'flow-sew',
    stageSequence: 4,
    stageNameSnapshot: 'Sewing',
    status: 'IN_PROGRESS',
  };
  const inline = {
    ...gate('Inline', 'FAILED'),
    executionMode: 'IN_PROCESS',
    executionMultiplicity: 'SINGLE',
    availabilityPolicy: 'WHILE_ASSOCIATED_ACTIVITY_ACTIVE',
    associatedProductionActivity: { id: 'flow-sew' },
    execution: { status: 'FINALIZED', outcome: 'FAIL' },
  } as unknown as JobOrderQualityActivity;
  expect(
    getFactoryWorkflow(
      job({ stages: [sewing] as JobOrderDetail['stages'], qualityActivities: [inline] }),
    ).canComplete,
  ).toBe(false);
  expect(
    getFactoryWorkflow(
      job({
        stages: [sewing] as JobOrderDetail['stages'],
        qualityActivities: [{ ...inline, execution: { ...inline.execution!, outcome: 'PASS' } }],
      }),
    ).canComplete,
  ).toBe(true);
});
it('provides an accurate Factory next action from runtime facts', () => {
  expect(getFactoryWorkflow(job()).nextAction).toEqual({
    label: 'Start Cutting',
    section: 'production',
  });
  expect(
    getFactoryWorkflow(job({ qualityActivities: [gate('PPM', 'AVAILABLE')] })).nextAction,
  ).toBeNull();
  expect(getFactoryWorkflow(job({ status: 'SENT_TO_FACTORY' })).nextAction).toEqual({
    label: 'Review and confirm',
    section: 'confirmation',
  });
  expect(
    getFactoryWorkflow(
      job({
        status: 'CANCELLED',
        preparedQuantityEntry: { available: true } as JobOrderDetail['preparedQuantityEntry'],
      }),
    ).nextAction,
  ).toBeNull();
});
