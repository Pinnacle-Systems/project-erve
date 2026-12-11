import {expect,it} from 'vitest';import type{JobOrderQualityActivity}from'@erve/types';import{canStartQualityWork,qualityDraft,qualityExecutionPath}from'./quality-work-actions.js';
const activity=(patch:object={})=>({processFlowVersionStageId:'pinned',status:'AVAILABLE',eligible:true,executionMultiplicity:'SINGLE',executionMode:'SEQUENTIAL_GATE',gateSatisfactionRequirement:'FINALIZED',qualityForm:{executionScope:'JOB_ORDER'},execution:null,executionHistory:[],...patch}) as unknown as JobOrderQualityActivity;
it('does not advertise completed meetings or PASS attempts as new work',()=>{
 expect(canStartQualityWork(activity({status:'COMPLETED',execution:{id:'e',status:'FINALIZED',outcome:null}}))).toBe(false);
 expect(canStartQualityWork(activity({status:'COMPLETED',qualityForm:{executionScope:'SIZE'},execution:{id:'e',status:'FINALIZED',outcome:'PASS'}}))).toBe(false);
 expect(canStartQualityWork(activity({status:'FAILED',gateSatisfactionRequirement:'OUTCOME_PASS',qualityForm:{executionScope:'SIZE'},execution:{id:'e',status:'FINALIZED',outcome:'FAIL'}}))).toBe(true);
});
it('uses authoritative Final availability and finds a real draft behind a finalized reinspection',()=>{
 const value=activity({executionMultiplicity:'BATCHED',status:'COMPLETED',execution:{id:'old',status:'FINALIZED'},coverage:{preparedQuantityAuthoritative:true,complete:false,reconciliationConflict:false,availableBySize:[{availableQuantity:10}]}});
 expect(canStartQualityWork(value)).toBe(true);
 expect(canStartQualityWork({...value,coverage:{...value.coverage!,reconciliationConflict:true}})).toBe(false);
 expect(canStartQualityWork({...value,coverage:{...value.coverage!,availableBySize:[]}})).toBe(false);
 const current={...value,executionHistory:[{id:'real-draft',status:'DRAFT',batchNumber:2,attemptNumber:1}]} as unknown as JobOrderQualityActivity;
 expect(qualityDraft(current)?.id).toBe('real-draft');expect(canStartQualityWork(current)).toBe(false);
});
it('keeps both persisted Sample session and form identities on resume/history links',()=>{
 const value=activity({qualityForm:{executionScope:'SIZE'},executionHistory:[{id:'execution',ppSampleSessionId:'session',ppSampleFormId:'form'}]});
 expect(qualityExecutionPath('job',value,'execution')).toBe('/qa/job?sessionId=session&formId=form');
 expect(qualityExecutionPath('job',value,'other')).toBe('/quality-executions/other');
});
