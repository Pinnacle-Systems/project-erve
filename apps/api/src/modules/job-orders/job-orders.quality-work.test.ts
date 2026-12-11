import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import request from 'supertest';
import { createId } from '@erve/shared';
import { createApp } from '../../app.js';
import { prisma } from '../../db/prisma.js';
import {
  createTestDistributor,
  createTestFactory,
  createTestUserAndToken,
  resetDatabase,
} from '../../test/helpers.js';

const app = createApp();

beforeEach(async () => {
  await resetDatabase();
});

afterAll(async () => {
  await prisma.$disconnect();
});

// A minimal graph reused by every case below: one Factory, one Style/Size,
// one Process Flow with exactly Cutting (production) -> Finishing
// (production) -> Final Inspection (quality, WHILE_ASSOCIATED_ACTIVITY_ACTIVE
// on Finishing, batched/PREPARED_QUANTITY — an isProcessFlowFinalActivity
// match) so a Job Order's Final Inspection becomes AVAILABLE the moment
// Finishing starts, without needing any quality-execution/batching fixture.
async function createGraph() {
  const admin = await createTestUserAndToken({
    email: `admin-${createId()}@test.local`,
    password: 'pass',
    roles: ['ADMIN'],
  });
  const factory = await createTestFactory();
  const otherFactory = await createTestFactory({ code: `OTHER-${createId()}`, name: 'Other Factory' });
  const factoryUser = await createTestUserAndToken({
    email: `factory-${createId()}@test.local`,
    password: 'pass',
    roles: ['FACTORY_USER'],
  });
  await prisma.userFactory.create({
    data: { id: createId(), userId: factoryUser.userId, factoryId: factory.id },
  });
  const otherFactoryUser = await createTestUserAndToken({
    email: `other-factory-${createId()}@test.local`,
    password: 'pass',
    roles: ['FACTORY_USER'],
  });
  await prisma.userFactory.create({
    data: { id: createId(), userId: otherFactoryUser.userId, factoryId: otherFactory.id },
  });
  const size = await prisma.size.create({
    data: { id: createId(), code: `SZ-${createId()}`, label: 'One Size', sizeType: 'AGE', sortOrder: 1 },
  });
  const season = await prisma.season.create({
    data: { id: createId(), code: `QW-${createId()}`, name: 'QW Season' },
  });
  const style = await prisma.style.create({
    data: {
      id: createId(),
      styleNumber: `ST-${createId()}`,
      styleName: 'QW Style',
      finalMrp: 500,
      seasonId: season.id,
    },
  });
  await prisma.styleSize.create({ data: { id: createId(), styleId: style.id, sizeId: size.id } });
  // CUR-007: Job Order creation requires an active Style->Factory mapping —
  // both Factories are exercised as a Job Order's own factoryId elsewhere
  // in this file (e.g. the cross-factory quality-work filter test), so both
  // need a mapping to the shared Style.
  await prisma.styleFactoryMapping.createMany({
    data: [
      { id: createId(), styleId: style.id, factoryId: factory.id, exFactoryPrice: 100 },
      { id: createId(), styleId: style.id, factoryId: otherFactory.id, exFactoryPrice: 100 },
    ],
  });
  const finalForm = await prisma.qualityForm.create({
    data: {
      id: createId(),
      code: `FINAL_${createId()}`,
      name: 'Final Inspection',
      versions: {
        create: {
          id: createId(),
          versionNumber: 1,
          activityType: 'INSPECTION',
          executionScope: 'JOB_ORDER',
          status: 'PUBLISHED',
          publishedAt: new Date(),
        },
      },
    },
    include: { versions: true },
  });
  const cuttingId = createId();
  const finishingId = createId();
  const finalActivityId = createId();
  const processFlow = await prisma.processFlow.create({
    data: {
      id: createId(),
      code: `QW_FLOW_${createId()}`,
      name: 'QW Flow',
      versions: {
        create: {
          id: createId(),
          versionNumber: 1,
          status: 'ACTIVE',
          stages: {
            create: [
              { id: cuttingId, sequence: 1, name: 'Cutting', code: 'CUTTING' },
              { id: finishingId, sequence: 2, name: 'Finishing', code: 'FINISHING' },
              {
                id: finalActivityId,
                sequence: 99,
                name: 'Final Inspection',
                code: 'FINAL',
                activityType: 'QUALITY',
                qualityFormVersionId: finalForm.versions[0]!.id,
                qualityExecutionMode: 'IN_PROCESS',
                associatedProductionActivityId: finishingId,
                qualityAvailabilityPolicy: 'WHILE_ASSOCIATED_ACTIVITY_ACTIVE',
                executionMultiplicity: 'BATCHED',
                coverageTarget: 'PREPARED_QUANTITY',
              },
            ],
          },
        },
      },
    },
    include: { versions: true },
  });
  return {
    admin,
    factory,
    otherFactory,
    factoryUserToken: factoryUser.token,
    otherFactoryUserToken: otherFactoryUser.token,
    style,
    size,
    finishingId,
    finalActivityId,
    finalForm,
    processFlowVersionId: processFlow.versions[0]!.id,
  };
}

async function createGraphWithRenamedActivities() {
  const graph = await createGraph();
  const activityName = 'Fabric readiness review';
  const inlineForm = await prisma.qualityForm.create({
    data: {
      id: createId(),
      code: 'CUSTOM_FABRIC_REVIEW',
      name: 'Fabric review checklist',
      versions: {
        create: {
          id: createId(),
          versionNumber: 1,
          activityType: 'INSPECTION',
          executionScope: 'JOB_ORDER',
          status: 'PUBLISHED',
          publishedAt: new Date(),
        },
      },
    },
    include: { versions: true },
  });
  const inlineActivity = await prisma.processFlowVersionStage.create({
    data: {
      id: createId(),
      processFlowVersionId: graph.processFlowVersionId,
      sequence: 7,
      name: activityName,
      code: 'CONFIGURED_INSPECTION',
      activityType: 'QUALITY',
      qualityFormVersionId: inlineForm.versions[0]!.id,
      qualityExecutionMode: 'IN_PROCESS',
      associatedProductionActivityId: graph.finishingId,
      qualityAvailabilityPolicy: 'WHILE_ASSOCIATED_ACTIVITY_ACTIVE',
      executionMultiplicity: 'SINGLE',
    },
  });
  await prisma.processFlowVersionStage.update({
    where: { id: graph.finalActivityId },
    data: { name: activityName },
  });
  return { ...graph, activityName, inlineActivity, inlineForm };
}

async function createOrderSheet(
  adminToken: string,
  graph: Awaited<ReturnType<typeof createGraph>>,
  quantity: number,
) {
  const distributor = await createTestDistributor({ code: `DIST-${createId()}` });
  const res = await request(app)
    .post('/purchase-orders')
    .set('Authorization', `Bearer ${adminToken}`)
    .send({
      distributorId: distributor.id,
      poDate: '2026-06-30',
      lines: [{ styleId: graph.style.id, sizes: [{ sizeId: graph.size.id, orderedQuantity: quantity }] }],
    });
  return res.body.data.id as string;
}

// Creates a Job Order and drives it through send-to-factory + confirm, so it
// satisfies the quality-work candidate predicate (factoryConfirmationStatus
// CONFIRMED, recordOrigin LIVE_WORKFLOW, an ACTIVE QUALITY stage). Does NOT
// start any production stage, so its Final Inspection stays NOT_AVAILABLE
// and contributes nothing to the queue — a cheap "candidate that yields no
// work" filler, exactly the majority case a real queue scans past.
async function createConfirmedJobOrder(
  graph: Awaited<ReturnType<typeof createGraph>>,
  quantity: number,
  factoryId: string = graph.factory.id,
) {
  const orderSheetId = await createOrderSheet(graph.admin.token, graph, quantity);
  const created = await request(app)
    .post('/job-orders')
    .set('Authorization', `Bearer ${graph.admin.token}`)
    .send({
      orderSheetIds: [orderSheetId],
      sizes: [{ sizeId: graph.size.id, quantity }],
      factoryId,
      processFlowVersionId: graph.processFlowVersionId,
      unitPrice: '100.00',
      disclaimerText: 'Factory commercial terms apply.',
    });
  const jobOrderId = created.body.data.id as string;
  const factoryUserToken =
    factoryId === graph.otherFactory.id ? graph.otherFactoryUserToken : graph.factoryUserToken;
  const sent = await request(app)
    .post(`/job-orders/${jobOrderId}/actions/send-to-factory`)
    .set('Authorization', `Bearer ${graph.admin.token}`)
    .set('Idempotency-Key', `send-${jobOrderId}`)
    .send({ expectedVersion: created.body.data.version });
  await request(app)
    .post(`/job-orders/${jobOrderId}/actions/confirm`)
    .set('Authorization', `Bearer ${factoryUserToken}`)
    .set('Idempotency-Key', `confirm-${jobOrderId}`)
    .send({
      expectedVersion: sent.body.data.version,
      expectedDisclaimerRevision: 1,
      acknowledgeDisclaimer: true,
    });
  return { jobOrderId };
}

// Same as above, but additionally starts Cutting -> completes Cutting ->
// starts Finishing, so Final Inspection becomes AVAILABLE (a real,
// actionable quality-work item).
async function createJobOrderWithAvailableQualityWork(
  graph: Awaited<ReturnType<typeof createGraph>>,
  quantity: number,
  factoryId: string = graph.factory.id,
) {
  const { jobOrderId } = await createConfirmedJobOrder(graph, quantity, factoryId);
  const factoryUserToken =
    factoryId === graph.otherFactory.id ? graph.otherFactoryUserToken : graph.factoryUserToken;
  const detail = await request(app)
    .get(`/job-orders/${jobOrderId}`)
    .set('Authorization', `Bearer ${graph.admin.token}`);
  const stages = detail.body.data.stages as Array<{ id: string; stageSequence: number }>;
  const cutting = stages.find((stage) => stage.stageSequence === 1)!;
  const finishing = stages.find((stage) => stage.stageSequence === 2)!;
  const started = await request(app)
    .post(`/job-orders/${jobOrderId}/actions/start-stage`)
    .set('Authorization', `Bearer ${factoryUserToken}`)
    .set('Idempotency-Key', `start-cutting-${jobOrderId}`)
    .send({ expectedVersion: detail.body.data.version, stageStatusId: cutting.id });
  const completed = await request(app)
    .post(`/job-orders/${jobOrderId}/actions/complete-stage`)
    .set('Authorization', `Bearer ${factoryUserToken}`)
    .set('Idempotency-Key', `complete-cutting-${jobOrderId}`)
    .send({ expectedVersion: started.body.data.version, stageStatusId: cutting.id });
  await request(app)
    .post(`/job-orders/${jobOrderId}/actions/start-stage`)
    .set('Authorization', `Bearer ${factoryUserToken}`)
    .set('Idempotency-Key', `start-finishing-${jobOrderId}`)
    .send({ expectedVersion: completed.body.data.version, stageStatusId: finishing.id });
  return { jobOrderId };
}

function qaToken(roles: Array<'ADMIN' | 'QA_USER'>) {
  return createTestUserAndToken({ email: `qa-${createId()}@test.local`, password: 'pass', roles });
}

describe('GET /job-orders/quality-work (QW1 pagination)', () => {
  it('retains the minimal QA Factory identity when internal Factory viability is projected', async () => {
    const graph = await createGraph();
    await createJobOrderWithAvailableQualityWork(graph, 10);
    const response = await request(app).get('/job-orders/quality-work').set('Authorization', `Bearer ${graph.admin.token}`).expect(200);
    expect(response.body.data.items).toHaveLength(1);
    expect(response.body.data.items[0].factory).toEqual({ id: graph.factory.id, code: graph.factory.code, name: graph.factory.name });
  });
  it('pages through every eligible activity with a stable cursor and no duplicates or omissions', async () => {
    const graph = await createGraph();
    const { jobOrderId: id1 } = await createJobOrderWithAvailableQualityWork(graph, 4);
    const { jobOrderId: id2 } = await createJobOrderWithAvailableQualityWork(graph, 4);
    const { jobOrderId: id3 } = await createJobOrderWithAvailableQualityWork(graph, 4);
    const qa = await qaToken(['QA_USER']);

    const page1 = await request(app)
      .get('/job-orders/quality-work')
      .query({ limit: 2 })
      .set('Authorization', `Bearer ${qa.token}`)
      .expect(200);
    expect(page1.body.data.items).toHaveLength(2);
    expect(page1.body.data.pageInfo.hasMore).toBe(true);
    expect(page1.body.data.pageInfo.nextCursor).toBeTruthy();

    const page2 = await request(app)
      .get('/job-orders/quality-work')
      .query({ limit: 2, cursor: page1.body.data.pageInfo.nextCursor })
      .set('Authorization', `Bearer ${qa.token}`)
      .expect(200);
    expect(page2.body.data.items).toHaveLength(1);
    expect(page2.body.data.pageInfo.hasMore).toBe(false);
    expect(page2.body.data.pageInfo.nextCursor).toBeNull();

    const allIds = [...page1.body.data.items, ...page2.body.data.items].map(
      (item: { jobOrderId: string }) => item.jobOrderId,
    );
    expect(new Set(allIds)).toEqual(new Set([id1, id2, id3]));
  }, 60000);

  it('filters by status, factory and search server-side', async () => {
    const graph = await createGraph();
    const { jobOrderId: availableId } = await createJobOrderWithAvailableQualityWork(graph, 4);
    // A confirmed-but-not-started Job Order is a candidate that yields no
    // queue rows at all (Final Inspection stays NOT_AVAILABLE) — it must
    // never appear regardless of filter.
    await createConfirmedJobOrder(graph, 4);
    const { jobOrderId: otherFactoryId } = await createJobOrderWithAvailableQualityWork(
      graph,
      4,
      graph.otherFactory.id,
    );
    const qa = await qaToken(['QA_USER']);

    const byStatus = await request(app)
      .get('/job-orders/quality-work')
      .query({ status: 'AVAILABLE', limit: 50 })
      .set('Authorization', `Bearer ${qa.token}`)
      .expect(200);
    const statusIds = byStatus.body.data.items.map((item: { jobOrderId: string }) => item.jobOrderId);
    expect(statusIds.sort()).toEqual([availableId, otherFactoryId].sort());

    const byFactory = await request(app)
      .get('/job-orders/quality-work')
      .query({ factoryId: graph.factory.id, limit: 50 })
      .set('Authorization', `Bearer ${qa.token}`)
      .expect(200);
    expect(
      byFactory.body.data.items.map((item: { jobOrderId: string }) => item.jobOrderId),
    ).toEqual([availableId]);

    const jobOrderNumber = (
      await request(app)
        .get(`/job-orders/${availableId}`)
        .set('Authorization', `Bearer ${graph.admin.token}`)
    ).body.data.jobOrderNumber as string;
    const bySearch = await request(app)
      .get('/job-orders/quality-work')
      .query({ search: jobOrderNumber, limit: 50 })
      .set('Authorization', `Bearer ${qa.token}`)
      .expect(200);
    expect(
      bySearch.body.data.items.map((item: { jobOrderId: string }) => item.jobOrderId),
    ).toEqual([availableId]);
  }, 60000);

  it('filters exact pinned form and activity identities before cursor pagination', async () => {
    const graph = await createGraphWithRenamedActivities();
    const { jobOrderId: older } = await createJobOrderWithAvailableQualityWork(graph, 4);
    const { jobOrderId: newer } = await createJobOrderWithAvailableQualityWork(graph, 4);
    await createJobOrderWithAvailableQualityWork(graph, 4, graph.otherFactory.id);
    const qa = await qaToken(['QA_USER']);
    const queue = () => request(app).get('/job-orders/quality-work').set('Authorization', `Bearer ${qa.token}`);

    const sharedFilters = {
      factoryId: graph.factory.id,
      status: 'AVAILABLE',
      conflict: false,
      search: graph.activityName,
      limit: 1,
    };
    const filters = { ...sharedFilters, formCode: ` ${graph.finalForm.code} ` };
    const first = await queue().query(filters).expect(200);
    expect(first.body.data.items).toHaveLength(1);
    expect(first.body.data.items[0]).toMatchObject({
      jobOrderId: newer,
      activity: {
        processFlowVersionStageId: graph.finalActivityId,
        name: graph.activityName,
        qualityForm: { code: graph.finalForm.code },
        qualityFormVersion: { id: graph.finalForm.versions[0]!.id, versionNumber: 1 },
      },
    });
    expect(first.body.data.pageInfo.hasMore).toBe(true);
    expect(first.body.data.pageInfo.nextCursor).toEqual(expect.any(String));

    const second = await queue().query({ ...filters, cursor: first.body.data.pageInfo.nextCursor }).expect(200);
    expect(second.body.data.items).toHaveLength(1);
    expect(second.body.data.items[0]).toMatchObject({
      jobOrderId: older,
      activity: { processFlowVersionStageId: graph.finalActivityId },
    });
    expect(second.body.data.pageInfo).toEqual({ limit: 1, hasMore: false, nextCursor: null });

    const activityFilters = { ...sharedFilters, activityId: graph.inlineActivity.id };
    const byActivity = await queue().query(activityFilters).expect(200);
    expect(byActivity.body.data.items).toHaveLength(1);
    expect(byActivity.body.data.items[0]).toMatchObject({
      jobOrderId: newer,
      activity: {
        processFlowVersionStageId: graph.inlineActivity.id,
        name: graph.activityName,
        qualityForm: { code: 'CUSTOM_FABRIC_REVIEW' },
      },
    });
    expect(byActivity.body.data.pageInfo.hasMore).toBe(true);
    const nextByActivity = await queue()
      .query({ ...activityFilters, cursor: byActivity.body.data.pageInfo.nextCursor })
      .expect(200);
    expect(nextByActivity.body.data.items).toHaveLength(1);
    expect(nextByActivity.body.data.items[0]).toMatchObject({
      jobOrderId: older,
      activity: { processFlowVersionStageId: graph.inlineActivity.id },
    });
    expect(nextByActivity.body.data.pageInfo).toEqual({ limit: 1, hasMore: false, nextCursor: null });
    const matchingIdentity = await queue().query({ ...filters, activityId: graph.finalActivityId }).expect(200);
    expect(matchingIdentity.body.data.items).toEqual(first.body.data.items);
    for (const noMatch of [
      { ...filters, activityId: graph.inlineActivity.id },
      { ...filters, formCode: 'FINAL' },
      { ...filters, formCode: graph.finalForm.code.toLowerCase() },
      { ...filters, formCode: graph.activityName },
      { ...filters, activityId: graph.activityName },
      { ...filters, status: 'IN_PROGRESS' },
      { ...filters, conflict: true },
      { ...filters, search: 'unmatched name' },
    ]) {
      const response = await queue().query(noMatch).expect(200);
      expect(response.body.data).toEqual({ items: [], pageInfo: { limit: 1, hasMore: false, nextCursor: null } });
    }
    await queue().query({ formCode: '  ' }).expect(400);
    await queue().query({ activityId: '  ' }).expect(400);
  }, 60000);

  it('rejects a non-QA-operations role', async () => {
    const graph = await createGraph();
    await request(app)
      .get('/job-orders/quality-work')
      .set('Authorization', `Bearer ${graph.factoryUserToken}`)
      .expect(403);
  });

  it('rejects an invalid cursor', async () => {
    const qa = await qaToken(['QA_USER']);
    await request(app)
      .get('/job-orders/quality-work')
      .query({ cursor: 'not-a-real-cursor' })
      .set('Authorization', `Bearer ${qa.token}`)
      .expect(400);
  });
});

describe('mobile quality read contracts', () => {
  it('projects only the resolved primary Style and its authorized primary image', async () => {
    const graph = await createGraph();
    const { jobOrderId } = await createJobOrderWithAvailableQualityWork(graph, 4);
    async function insertImage(fileName: string, isPrimary: boolean, sortOrder: number) {
      return prisma.styleImage.create({
        data: {
          id: createId(),
          style: { connect: { id: graph.style.id } },
          isPrimary,
          sortOrder,
          file: {
            create: {
              id: createId(),
              fileName,
              mimeType: 'image/jpeg',
              sizeBytes: 16,
              storageKey: `quality-work/${createId()}.jpg`,
            },
          },
        },
      });
    }
    const gallery = await insertImage('gallery.jpg', false, 0);
    const primary = await insertImage('primary.jpg', true, 1);
    const qa = await qaToken(['QA_USER']);
    const queue = await request(app).get('/job-orders/quality-work').set('Authorization', `Bearer ${qa.token}`).expect(200);
    expect(queue.body.data.items).toHaveLength(1);
    const item = queue.body.data.items[0];
    expect(item).toMatchObject({
      jobOrderId,
      primaryStyle: {
        consistent: true,
        style: {
          id: graph.style.id,
          styleNumber: graph.style.styleNumber,
          styleName: graph.style.styleName,
          primaryImage: { id: primary.id, styleId: graph.style.id, fileName: 'primary.jpg' },
        },
      },
    });
    expect(JSON.stringify(item)).not.toContain(gallery.id);
    expect(JSON.stringify(item)).not.toContain('storageKey');
    expect(item).not.toHaveProperty('lines');
  });

  it('allows Merchandiser discovery of authorized Job Orders while preserving queue role restrictions', async () => {
    const graph = await createGraphWithRenamedActivities();
    const { jobOrderId } = await createJobOrderWithAvailableQualityWork(graph, 4, graph.otherFactory.id);
    await createJobOrderWithAvailableQualityWork(graph, 4);
    const merch = await createTestUserAndToken({ email: 'quality-visibility-merch@test.local', password: 'pass', roles: ['MERCHANDISER'] });
    const qa = await qaToken(['QA_USER']);
    const management = await createTestUserAndToken({ email: 'quality-visibility-management@test.local', password: 'pass', roles: ['SENIOR_MANAGEMENT'] });
    const visibility = (token: string) => request(app).get('/job-orders/quality-visibility').set('Authorization', `Bearer ${token}`);
    const filter = { formCode: 'CUSTOM_FABRIC_REVIEW', factoryId: graph.otherFactory.id, activityId: graph.inlineActivity.id };

    await request(app).get(`/job-orders/${jobOrderId}`).set('Authorization', `Bearer ${merch.token}`).expect(200);
    const authorized = await visibility(merch.token).query(filter).expect(200);
    expect(authorized.body.data.items).toHaveLength(1);
    expect(authorized.body.data.items[0]).toMatchObject({ jobOrderId, activity: { processFlowVersionStageId: graph.inlineActivity.id } });
    for (const token of [graph.admin.token, qa.token]) {
      expect((await visibility(token).query(filter).expect(200)).body.data).toEqual(authorized.body.data);
    }
    await visibility(graph.factoryUserToken).query(filter).expect(403);
    await visibility(management.token).query(filter).expect(403);
    await request(app).get('/job-orders/quality-visibility').expect(401);
    await request(app).get('/job-orders/quality-work').set('Authorization', `Bearer ${merch.token}`).expect(403);
    await request(app).get('/job-orders/quality-work/summary').set('Authorization', `Bearer ${merch.token}`).expect(403);
    expect(await prisma.qualityActivityExecution.count()).toBe(0);
  }, 60000);

  it('keeps start, draft update, finalization, retry, batch and reinspection restricted to QA operations', async () => {
    const graph = await createGraphWithRenamedActivities();
    const { jobOrderId } = await createJobOrderWithAvailableQualityWork(graph, 4);
    const merch = await createTestUserAndToken({ email: 'quality-visibility-mutation@test.local', password: 'pass', roles: ['MERCHANDISER'] });
    await request(app).get('/job-orders/quality-visibility').set('Authorization', `Bearer ${merch.token}`).expect(200);
    const inlineStart = `/job-orders/${jobOrderId}/quality-activities/${graph.inlineActivity.id}/executions`;
    const finalStart = `/job-orders/${jobOrderId}/quality-activities/${graph.finalActivityId}/executions`;
    const merchAuth = `Bearer ${merch.token}`;
    const qa = await qaToken(['QA_USER']);
    const qaAuth = `Bearer ${qa.token}`;

    await request(app).post(inlineStart).set('Authorization', merchAuth).send({}).expect(403);
    const inline = (await request(app).post(inlineStart).set('Authorization', qaAuth).send({}).expect(201)).body.data;
    const execution = `/quality-executions/${inline.id}`;
    await request(app).get(execution).set('Authorization', merchAuth).expect(200);
    await request(app).get(execution).set('Authorization', `Bearer ${graph.factoryUserToken}`).expect(403);
    await request(app).put(execution).set('Authorization', merchAuth).send({ expectedVersion: inline.version }).expect(403);
    await request(app).post(`${execution}/finalize`).set('Authorization', merchAuth).send({ expectedVersion: inline.version }).expect(403);
    await prisma.qualityActivityExecution.update({
      where: { id: inline.id },
      data: { status: 'FINALIZED', outcome: 'FAIL', finalizedAt: new Date(), finalizedById: qa.userId },
    });
    await request(app).post(inlineStart).set('Authorization', merchAuth).send({}).expect(403);
    const retry = (await request(app).post(inlineStart).set('Authorization', qaAuth).send({}).expect(201)).body.data;
    expect(retry.attemptNumber).toBe(2);

    const detail = (await request(app).get(`/job-orders/${jobOrderId}`).set('Authorization', qaAuth).expect(200)).body.data;
    const jobOrderLineSizeId = detail.lines[0].sizes[0].id;
    await request(app)
      .post(`/job-orders/${jobOrderId}/actions/update-prepared-quantity`)
      .set('Authorization', `Bearer ${graph.factoryUserToken}`)
      .set('Idempotency-Key', 'test-prepared-quantity')
      .send({ expectedVersion: detail.version, sizes: [{ jobOrderLineSizeId, preparedQuantity: 4 }] })
      .expect(200);
    const allocations = [{ jobOrderLineSizeId, quantity: 1 }];
    await request(app).post(finalStart).set('Authorization', merchAuth).send({ allocations }).expect(403);
    const final = (await request(app).post(finalStart).set('Authorization', qaAuth).send({ allocations }).expect(201)).body.data;
    const batch = `/quality-executions/final-batches/${final.finalBatch.id}`;
    await request(app).get(batch).set('Authorization', merchAuth).expect(200);
    await request(app).post(`${batch}/cancel`).set('Authorization', merchAuth).send({ reason: 'Fixture' }).expect(403);
    await request(app).post(`${batch}/permanently-reject`).set('Authorization', merchAuth).send({ reason: 'Fixture' }).expect(403);
    await prisma.finalQualityBatch.update({
      where: { id: final.finalBatch.id },
      data: {
        disposition: 'AWAITING_REINSPECTION',
        executions: {
          update: {
            where: { id: final.id },
            data: { status: 'FINALIZED', outcome: 'FAIL', finalizedAt: new Date(), finalizedById: qa.userId },
          },
        },
      },
    });
    await request(app).post(`${batch}/reinspect`).set('Authorization', merchAuth).send({}).expect(403);
    const reinspection = (await request(app).post(`${batch}/reinspect`).set('Authorization', qaAuth).send({}).expect(201)).body.data;
    expect(reinspection.attemptNumber).toBe(2);
  }, 60000);

  it('advertises the exact read contracts to Job Order viewers without widening their access', async () => {
    const graph = await createGraph();
    await createJobOrderWithAvailableQualityWork(graph, 4);
    const endpoint = '/job-orders/mobile-capabilities';
    await request(app).get(endpoint).expect(401);
    const capabilities = await request(app).get(endpoint).set('Authorization', `Bearer ${graph.factoryUserToken}`).expect(200);
    expect(capabilities.body.data).toEqual({
      assignedTasks: { version: 1, scope: true, style: true },
      qualityWork: { version: 1, formCode: true, activityId: true, style: true, readOnlyVisibility: true },
    });
    const nonViewer = await createTestUserAndToken({ email: 'quality-capability-distributor@test.local', password: 'pass', roles: ['DISTRIBUTOR'] });
    await request(app).get(endpoint).set('Authorization', `Bearer ${nonViewer.token}`).expect(403);

    const assigned = () => request(app).get('/job-orders/assigned-tasks').set('Authorization', `Bearer ${graph.factoryUserToken}`);
    const active = await assigned().query({ scope: 'ACTIVE' }).expect(200);
    expect(active.body.data.items).toHaveLength(1);
    expect(active.body.data.items[0].primaryStyle).toMatchObject({
      consistent: true,
      style: { id: graph.style.id, styleNumber: graph.style.styleNumber },
    });
    const history = await assigned().query({ scope: 'HISTORY' }).expect(200);
    expect(history.body.data.items).toEqual([]);
    await request(app).get('/job-orders/quality-visibility').set('Authorization', `Bearer ${graph.factoryUserToken}`).expect(403);
  });
});

describe('GET /job-orders/quality-work/summary (QW1 summary parity)', () => {
  it('derives factual status counts through the same evaluation path as the list, with no synthetic pending bucket', async () => {
    const graph = await createGraph();
    await createJobOrderWithAvailableQualityWork(graph, 4);
    await createJobOrderWithAvailableQualityWork(graph, 4);
    await createConfirmedJobOrder(graph, 4);
    const qa = await qaToken(['QA_USER']);

    const summary = await request(app)
      .get('/job-orders/quality-work/summary')
      .set('Authorization', `Bearer ${qa.token}`)
      .expect(200);
    const list = await request(app)
      .get('/job-orders/quality-work')
      .query({ limit: 100 })
      .set('Authorization', `Bearer ${qa.token}`)
      .expect(200);

    expect(summary.body.data).not.toHaveProperty('pending');
    expect(summary.body.data.byStatus).not.toHaveProperty('NOT_AVAILABLE');
    expect(summary.body.data.byStatus.AVAILABLE).toBe(2);
    expect(
      list.body.data.items.filter((item: { activity: { status: string } }) => item.activity.status === 'AVAILABLE')
        .length,
    ).toBe(summary.body.data.byStatus.AVAILABLE);
    expect(summary.body.data.reconciliationConflict).toBe(0);
  }, 60000);
});

describe('QW1 regression: an eligible item beyond the old top-100 candidate window remains reachable', () => {
  it('finds the oldest eligible activity across paginated requests even with 105 newer candidates ahead of it', async () => {
    const graph = await createGraph();
    // Created FIRST -> smallest id -> sorts LAST in the id-desc candidate
    // scan the old `take: 100, orderBy: updatedAt desc` window would have
    // pushed this out of (a newer JO's updatedAt always wins that ordering).
    const { jobOrderId: targetId } = await createJobOrderWithAvailableQualityWork(graph, 4);

    const FILLER_COUNT = 105;
    for (let index = 0; index < FILLER_COUNT; index += 1) {
      await createConfirmedJobOrder(graph, 4);
    }

    const qa = await qaToken(['QA_USER']);
    const seen = new Set<string>();
    let cursor: string | undefined;
    let hasMore = true;
    let guard = 0;
    while (hasMore && guard < 50) {
      guard += 1;
      const page = await request(app)
        .get('/job-orders/quality-work')
        .query(cursor ? { limit: 10, cursor } : { limit: 10 })
        .set('Authorization', `Bearer ${qa.token}`)
        .expect(200);
      for (const item of page.body.data.items as Array<{ jobOrderId: string }>) {
        seen.add(item.jobOrderId);
      }
      hasMore = page.body.data.pageInfo.hasMore;
      cursor = page.body.data.pageInfo.nextCursor ?? undefined;
    }

    expect(seen.has(targetId)).toBe(true);
  }, 300000);
});
