import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication, ValidationPipe } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../../src/app.module';
import { PrismaService } from '../../src/prisma/prisma.service';
import * as jwt from 'jsonwebtoken';

describe('Dispute Comments (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  const signToken = (userId: string, role = 'USER') => {
    return jwt.sign({ sub: userId, userId, role, email: `${userId}@test.com` }, process.env.JWT_SECRET || 'test-super-secret-jwt-key-for-ci-pipeline', { expiresIn: '1h' });
  };

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();

    prisma = app.get(PrismaService);
  });

  afterAll(async () => {
    await app.close();
  });

  it('hides internal notes from non-admins and returns 409 on closed disputes', async () => {
    const user1 = 'user-comm-1';
    const adminUser = 'admin-comm-1';
    const disputeId = '11111111-2222-3333-4444-555555555555';

    // Create test dispute record directly
    await prisma.dispute.upsert({
      where: { id: disputeId },
      update: { status: 'OPEN' },
      create: {
        id: disputeId,
        initiatorId: user1,
        respondentId: 'user-comm-2',
        status: 'OPEN',
        reason: 'Test dispute',
      },
    });

    // Post a regular comment as user1
    const res1 = await request(app.getHttpServer())
      .post(`/disputes/${disputeId}/comments`)
      .set('Authorization', `Bearer ${signToken(user1, 'USER')}`)
      .send({ content: 'Hello dispute' });
    expect(res1.status).toBe(201);

    // Post an internal note as admin
    const res2 = await request(app.getHttpServer())
      .post(`/disputes/${disputeId}/comments`)
      .set('Authorization', `Bearer ${signToken(adminUser, 'ADMIN')}`)
      .send({ content: 'Secret admin note', internal: true });
    expect(res2.status).toBe(201);

    // Get dispute as user1 -> internal note should NOT appear
    const getRes1 = await request(app.getHttpServer())
      .get(`/disputes/${disputeId}`)
      .set('Authorization', `Bearer ${signToken(user1, 'USER')}`);
    expect(getRes1.status).toBe(200);
    expect(getRes1.body.comments.length).toBe(1);
    expect(getRes1.body.comments[0].content).toBe('Hello dispute');

    // Get dispute as admin -> internal note SHOULD appear
    const getRes2 = await request(app.getHttpServer())
      .get(`/disputes/${disputeId}`)
      .set('Authorization', `Bearer ${signToken(adminUser, 'ADMIN')}`);
    expect(getRes2.status).toBe(200);
    expect(getRes2.body.comments.length).toBe(2);

    // Mark dispute as RESOLVED
    await prisma.dispute.update({
      where: { id: disputeId },
      data: { status: 'RESOLVED' },
    });

    // Posting on resolved dispute should return 409
    const res3 = await request(app.getHttpServer())
      .post(`/disputes/${disputeId}/comments`)
      .set('Authorization', `Bearer ${signToken(user1, 'USER')}`)
      .send({ content: 'Another comment' });
    expect(res3.status).toBe(409);
  });
});
