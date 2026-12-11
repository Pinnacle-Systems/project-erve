import type {JobOrderQualityActivity} from '@erve/types';

export function qualityDraft(activity:JobOrderQualityActivity) {
 return [...activity.executionHistory].filter(execution=>execution.status==='DRAFT')
  .sort((left,right)=>right.batchNumber-left.batchNumber||right.attemptNumber-left.attemptNumber)[0]
  ?? (activity.execution?.status==='DRAFT'?activity.execution:undefined);
}
export function canStartQualityWork(activity:JobOrderQualityActivity):boolean {
 if(!activity.eligible||qualityDraft(activity)||activity.status==='NOT_AVAILABLE'||activity.status==='MISSED')return false;
 if(activity.executionMultiplicity==='BATCHED')return Boolean(activity.coverage?.preparedQuantityAuthoritative&&!activity.coverage.complete&&!activity.coverage.reconciliationConflict&&activity.coverage.availableBySize?.some(size=>size.availableQuantity>0));
 if(!activity.execution)return activity.status==='AVAILABLE';
 const sample=activity.qualityForm.executionScope==='SIZE'&&activity.executionMode==='SEQUENTIAL_GATE'&&activity.gateSatisfactionRequirement==='OUTCOME_PASS';
 const inline=activity.qualityForm.executionScope==='JOB_ORDER'&&activity.executionMode==='IN_PROCESS'&&activity.executionMultiplicity==='SINGLE'&&activity.availabilityPolicy==='WHILE_ASSOCIATED_ACTIVITY_ACTIVE';
 return (sample||inline)&&activity.status==='FAILED'&&activity.execution.status==='FINALIZED'&&activity.execution.outcome==='FAIL';
}
export function qualityExecutionPath(jobOrderId:string,activity:JobOrderQualityActivity,executionId:string):string {
 const record=activity.executionHistory.find(execution=>execution.id===executionId);
 if(activity.qualityForm.executionScope==='SIZE'&&record?.ppSampleSessionId&&record.ppSampleFormId)
  return `/qa/${jobOrderId}?sessionId=${encodeURIComponent(record.ppSampleSessionId)}&formId=${encodeURIComponent(record.ppSampleFormId)}`;
 return `/quality-executions/${executionId}`;
}
