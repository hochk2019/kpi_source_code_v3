// Route của trợ lý AI: /api/v4/ai (spec ai-assistant). Mọi route đọc phiên đăng nhập; quyền kiểm ở AiService
// (aiUse để dùng, accountManage để cài đặt). Trả { ok, data } / { ok: false, error: { code, message } }.

import express, { type Request, type Response, type Router } from 'express';

import type { AuthStore } from '../auth/authStore.js';
import { readSessionAccount, readSessionTokenFromRequest } from '../auth/authSessionContext.js';
import { AiHttpError, type AiService } from './aiService.js';
import type { AiActor } from './aiTools.js';

export function buildAiRouter(options: { service: AiService; authStore?: AuthStore }): Router {
  const router = express.Router();
  const { service } = options;

  const readActor = async (req: Request): Promise<AiActor | null> => {
    const account = await readSessionAccount(options.authStore, readSessionTokenFromRequest(req));
    if (!account) return null;
    return { username: account.username, role: account.role, name: account.name ?? account.username, permissions: account.permissions ?? {}, memberName: account.memberName ?? null, teamName: account.teamName ?? null };
  };

  const handle = (run: (actor: AiActor | null, req: Request) => Promise<unknown>) => (req: Request, res: Response) => {
    void (async () => {
      try {
        res.json({ ok: true, data: await run(await readActor(req), req) });
      } catch (error) {
        if (error instanceof AiHttpError) {
          res.status(error.status).json({ ok: false, error: { code: error.code, message: error.message } });
          return;
        }
        console.error('ai assistant route failed', error);
        res.status(500).json({ ok: false, error: { code: 'internal_error', message: 'Trợ lý gặp lỗi. Thử lại sau ít phút.' } });
      }
    })();
  };
  const id = (req: Request) => `${req.params.id ?? ''}`;

  router.get('/status', handle((actor) => service.status(actor)));
  router.get('/operations', handle((actor) => service.operations(actor)));
  router.get('/learning', handle((actor) => service.learning(actor)));
  router.post('/learning/explain', handle((actor) => service.explainTrends(actor)));
  router.post('/learning/decision', handle((actor, req) => service.decidePattern(actor, req.body)));
  router.post('/evidence', handle((actor, req) => service.evidence(actor,req.body)));
  router.get('/notes', handle((actor) => service.notes(actor)));
  router.post('/notes', handle((actor, req) => service.saveNote(actor, req.body)));
  router.delete('/notes/:id', handle((actor, req) => service.removeNote(actor, id(req))));
  router.post('/chat', handle((actor, req) => service.chat(actor, req.body)));
  router.get('/conversations', handle((actor) => service.listConversations(actor)));
  router.get('/conversations/:id', handle((actor, req) => service.readConversation(actor, id(req))));
  router.post('/messages/:id/feedback', handle((actor, req) => service.feedback(actor, id(req), (req.body as { helpful?: unknown } | undefined)?.helpful)));
  router.post('/actions/:id/confirm', handle((actor, req) => service.decideAction(actor, id(req), true)));
  router.post('/actions/:id/cancel', handle((actor, req) => service.decideAction(actor, id(req), false)));
  router.get('/briefing', handle((actor) => service.briefing(actor)));
  router.post('/briefing/refresh', handle((actor) => service.briefing(actor, { refresh: true })));
  router.post('/briefing/read', handle((actor) => service.markBriefingRead(actor)));

  router.get('/admin', handle((actor) => service.adminOverview(actor)));
  router.put('/admin/settings', handle((actor, req) => service.saveSettings(actor, req.body)));
  router.post('/admin/connections/test', handle((actor, req) => service.testConnection(actor, req.body)));
  router.post('/admin/connections/models', handle((actor, req) => service.connectionModels(actor, req.body)));
  router.post('/admin/connections', handle((actor, req) => service.saveConnection(actor, req.body)));
  router.delete('/admin/connections/:id', handle((actor, req) => service.deleteConnection(actor, id(req))));
  router.put('/admin/learnings/:id', handle((actor, req) => service.reviewLearning(actor, id(req), req.body)));
  router.delete('/admin/learnings/:id', handle((actor, req) => service.deleteLearning(actor, id(req))));

  return router;
}

/** Bộ hẹn giờ bản tin sáng: cứ `intervalMs` gọi runBriefings một lần (tự bỏ qua khi chưa đến giờ hoặc đã có bản tin). */
export function startAiBriefingTicker(service: AiService, intervalMs = 10 * 60 * 1000): { stop: () => void } {
  let running = false;
  const timer = setInterval(() => {
    if (running) return;
    running = true;
    service
      .runBriefings()
      .catch((error) => console.error('ai briefing run failed', error))
      .finally(() => {
        running = false;
      });
  }, intervalMs);
  timer.unref?.();
  return { stop: () => clearInterval(timer) };
}
