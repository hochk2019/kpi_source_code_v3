import express, { type Router } from 'express';

import type { DomainModule } from '../../app/domain-module.js';
import type { SystemEventWriter } from '../admin/systemEvents.js';
import { AuthController, type ReadAuthNetwork } from './AuthController.js';
import type { AuthStore } from './authStore.js';
import { AuthService } from './authService.js';

// design 9: cổng phụ tùy chọn — events ghi nhật ký hệ thống, readNetwork đọc
// nhận diện mạng của máy khách. Thiếu chúng (test cũ) thì auth chạy như trước.
export type AuthRouterPorts = {
  events?: SystemEventWriter;
  readNetwork?: ReadAuthNetwork;
};

export function buildAuthRouter(domainModule: DomainModule, authStore: AuthStore, ports?: AuthRouterPorts): Router {
  const router = express.Router();
  const service = new AuthService(authStore, { events: ports?.events });
  const controller = new AuthController(service, ports?.readNetwork);

  router.get('/__meta', (_req, res) => {
    res.json({ ok: true, module: domainModule });
  });

  router.get('/session', (req, res) => void controller.session(req, res));
  router.post('/login', (req, res) => void controller.login(req, res));
  router.post('/logout', (req, res) => void controller.logout(req, res));
  router.get('/accounts', (req, res) => void controller.listAccounts(req, res));
  router.post('/accounts', (req, res) => void controller.createAccount(req, res));
  router.patch('/accounts/:username', (req, res) => void controller.updateAccount(req, res));
  router.post('/accounts/:username/password', (req, res) => void controller.setAccountPassword(req, res));
  router.post('/accounts/:username/restore', (req, res) => void controller.restoreAccount(req, res));
  router.delete('/accounts/:username', (req, res) => void controller.deleteAccount(req, res));
  router.post('/password/change', (req, res) => void controller.changeOwnPassword(req, res));

  return router;
}
