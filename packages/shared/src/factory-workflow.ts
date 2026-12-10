import type { JobOrderDetail } from '@erve/types';

export type FactoryNextAction = {
  label: string;
  section: 'confirmation' | 'production' | 'prepared';
};

/** Presentation of existing runtime facts. Every write is still authorized and checked by the API. */
export function getFactoryWorkflow(
  job: Pick<
    JobOrderDetail,
    | 'status'
    | 'stages'
    | 'qualityActivities'
    | 'preparedQuantityEntry'
    | 'historicalImport'
    | 'factoryActionEligibility'
  >,
) {
  const nextStage = job.stages.find((stage) => stage.status !== 'COMPLETED');
  const gateLocked = Boolean(
    nextStage &&
    job.qualityActivities.some(
      (activity) =>
        activity.executionMode === 'SEQUENTIAL_GATE' &&
        activity.sequence < nextStage.stageSequence &&
        activity.status !== 'COMPLETED' &&
        !activity.executionHistory?.some(
          (execution) =>
            execution.status === 'FINALIZED' &&
            (activity.gateSatisfactionRequirement === 'FINALIZED' || execution.outcome === 'PASS'),
        ),
    ),
  );
  const inlineLocked = Boolean(
    nextStage?.status === 'IN_PROGRESS' &&
    job.qualityActivities.some(
      (activity) =>
        activity.executionMode === 'IN_PROCESS' &&
        activity.executionMultiplicity === 'SINGLE' &&
        activity.availabilityPolicy === 'WHILE_ASSOCIATED_ACTIVITY_ACTIVE' &&
        activity.associatedProductionActivity?.id === nextStage.processFlowVersionStageId &&
        (activity.execution?.status !== 'FINALIZED' || activity.execution.outcome !== 'PASS'),
    ),
  );
  const live = !job.historicalImport && !['CLOSED', 'CANCELLED'].includes(job.status);
  const canAct =
    live &&
    job.factoryActionEligibility?.production !== false &&
    ['CONFIRMED_BY_FACTORY', 'IN_PRODUCTION'].includes(job.status);
  const canStart = canAct && !gateLocked && nextStage?.status === 'NOT_STARTED';
  const canComplete = canAct && !gateLocked && !inlineLocked && nextStage?.status === 'IN_PROGRESS';
  const canPrepare =
    live &&
    job.factoryActionEligibility?.production !== false &&
    job.preparedQuantityEntry?.available === true;
  const nextAction: FactoryNextAction | null = !live
    ? null
    : job.status === 'SENT_TO_FACTORY' && job.factoryActionEligibility?.confirm !== false
      ? { label: 'Review and confirm', section: 'confirmation' }
      : canStart
        ? { label: `Start ${nextStage!.stageNameSnapshot}`, section: 'production' }
        : canComplete
          ? { label: `Complete ${nextStage!.stageNameSnapshot}`, section: 'production' }
          : canPrepare
            ? { label: 'Update prepared quantities', section: 'prepared' }
            : null;
  return { nextStage, gateLocked, inlineLocked, canStart, canComplete, canPrepare, nextAction };
}
