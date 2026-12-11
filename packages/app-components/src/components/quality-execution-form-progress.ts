import {
  calculateQualityExecutionOutcome,
  type QualityExecutionPayload,
  type QualityExecutionView,
} from '@erve/types';

type Definition = Record<string, unknown>;
const definitions = (value: unknown): Definition[] =>
  Array.isArray(value)
    ? value.filter((item): item is Definition => item !== null && typeof item === 'object')
    : [];

export interface RequiredControl {
  componentId: string;
  fieldKey: string;
  rowIndex?: number;
  label: string;
  complete: boolean;
}

// Match the fields the execution service requires at finalization. Conditional
// requirements follow the calculated result, including failed physical batches.
export function requiredControls(execution: QualityExecutionView, draft: QualityExecutionPayload) {
  const controls: RequiredControl[] = [];
  const hasOutcome = execution.sections.some(section => section.components.some(component => component.type === 'INSPECTION_OUTCOME'));
  const outcome = hasOutcome ? calculateQualityExecutionOutcome(draft) : undefined;
  for (const section of [...execution.sections].sort((a, b) => a.sequence - b.sequence)) {
    for (const component of [...section.components].sort((a, b) => a.sequence - b.sequence)) {
      const { id, config, type } = component;
      const add = (fieldKey: unknown, label: unknown, value: unknown, rowIndex?: number) => {
        controls.push({
          componentId: id,
          fieldKey: String(fieldKey),
          label: String(label),
          complete: typeof value === 'string' ? Boolean(value.trim()) : Boolean(value),
          rowIndex,
        });
      };
      switch (type) {
        case 'CHECKLIST':
          for (const field of definitions(config.items))
            add(
              field.key,
              field.label,
              draft.checklistResponses.find((x) => x.componentId === id && x.itemKey === field.key)
                ?.response,
            );
          break;
        case 'TEST_RESULTS':
          for (const field of definitions(config.tests))
            add(
              field.key,
              field.label,
              draft.testResults.find((x) => x.componentId === id && x.testKey === field.key)
                ?.response,
            );
          break;
        case 'AQL_RESULT':
          for (const criterion of definitions(config.criteria)) {
            const row = draft.aqlResults.find(
              (x) => x.componentId === id && x.severity === criterion.severity,
            );
            for (const key of ['maxAllowed', 'found'] as const)
              add(
                `${criterion.severity}.${key}`,
                `${criterion.severity} ${key === 'found' ? 'found' : 'maximum allowed'}`,
                row?.[key] != null,
              );
          }
          break;
        case 'FIELD_GROUP':
        case 'QUANTITY_RECONCILIATION':
          for (const field of definitions(config.fields).filter(
            (f) => f.required === true && f.source !== 'SYSTEM',
          ))
            add(
              field.key,
              field.label,
              type === 'FIELD_GROUP'
                ? draft.fieldResponses.find((x) => x.componentId === id && x.fieldKey === field.key)
                    ?.value
                : draft.quantities.some((x) => x.componentId === id && x.fieldKey === field.key),
            );
          break;
        case 'COMMENTS':
          if (config.required === true)
            add('value', component.title, draft.comments.find((x) => x.componentId === id)?.value);
          break;
        case 'ATTENDEE_LIST':
        case 'SIGNATURES':
          for (const role of definitions(config.roles).filter((r) => r.required === true))
            add(
              role.key,
              role.label,
              type === 'SIGNATURES'
                ? draft.signoffs.find((x) => x.componentId === id && x.roleKey === role.key)
                    ?.signatoryName
                : draft.attendees.find((x) => x.componentId === id && x.roleKey === role.key)
                    ?.attendeeName,
            );
          break;
        case 'ACTION_LIST':
        case 'CORRECTIVE_ACTIONS':
          (type === 'ACTION_LIST' ? draft.actions : draft.correctiveActions)
            .filter((x) => x.componentId === id)
            .forEach((row, rowIndex) => {
              for (const field of definitions(config.columns).filter((f) => f.required === true))
                add(field.key, field.label, String(row.values[String(field.key)] ?? ''), rowIndex);
            });
          break;
        case 'INSPECTION_OUTCOME':
          if (config.remarksRequiredWhen === outcome)
            add('remarks', 'Outcome remarks', draft.outcome?.remarks);
          if (execution.finalBatch && outcome === 'FAIL')
            add('rejectionReason', 'Rejection / Defect Reason', draft.outcome?.rejectionReason);
          break;
        case 'ATTACHMENTS':
          for (const req of definitions(config.requirements).filter(
            (r) =>
              r.required === true ||
              r.requiredWhen === 'ALWAYS' ||
              (r.requiredWhen === 'INSPECTION_FAILED' && outcome === 'FAIL'),
          ))
            add(
              req.key,
              req.label,
              execution.attachments.some(
                (x) => x.componentId === id && x.requirementKey === req.key,
              ),
            );
          break;
      }
    }
  }
  return controls;
}
