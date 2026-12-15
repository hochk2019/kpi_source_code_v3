import type { Request, Response } from 'express';
import { ZodError, z } from 'zod';

import { ACCOUNT_PERMISSION_KEYS } from '../../../../packages/domain/src/accountRoles.js';
import {
  MIN_PASSWORD_LENGTH,
  VIEW_AS_COOKIE_NAME,
  SESSION_COOKIE_NAME,
  clearSessionCookie,
  clearViewAsCookie,
  getRequestCookies,
  getSessionTokenFromRequest,
  setSessionCookie,
} from './authShared.js';
import { AuthHttpError, AuthService, type AuthNetworkContext } from './authService.js';

// design 9: controller nhận hàm đọc nhận diện mạng từ request (điểm đọc duy
// nhất phía auth) — test có thể không truyền, khi đó sự kiện/phiên không có ip.
export type ReadAuthNetwork = (req: Request) => AuthNetworkContext;

const permissionShape = Object.fromEntries(
  ACCOUNT_PERMISSION_KEYS.map((key) => [key, z.boolean().optional()]),
);

const loginBodySchema = z.object({
  username: z.string().trim().min(1),
  password: z.string().min(1),
});

const createAccountBodySchema = z.object({
  username: z.string().trim().min(1),
  // design 4.4: tùy chọn — thiếu thì máy chủ sinh mật khẩu tạm.
  password: z.string().trim().min(MIN_PASSWORD_LENGTH).optional(),
  role: z.string().trim().optional(),
  name: z.string().trim().optional(),
  permissions: z.object(permissionShape).partial().optional(),
  memberId: z.string().trim().nullable().optional(),
  memberName: z.string().trim().nullable().optional(),
  teamId: z.string().trim().nullable().optional(),
  teamName: z.string().trim().nullable().optional(),
});

const updateAccountBodySchema = z.object({
  role: z.string().trim().optional(),
  name: z.string().trim().optional(),
  permissions: z.object(permissionShape).partial().optional(),
  memberId: z.string().trim().nullable().optional(),
  memberName: z.string().trim().nullable().optional(),
  teamId: z.string().trim().nullable().optional(),
  teamName: z.string().trim().nullable().optional(),
  // design 4.5: khóa/mở khóa tài khoản qua cùng route PATCH.
  status: z.enum(['active', 'locked']).optional(),
});

const setPasswordBodySchema = z.object({
  password: z.string().trim().min(MIN_PASSWORD_LENGTH).optional(),
});

const changeOwnPasswordBodySchema = z.object({
  username: z.string().trim().min(1),
  currentPassword: z.string().min(1),
  newPassword: z.string().trim().min(MIN_PASSWORD_LENGTH),
});

export class AuthController {
  constructor(
    private readonly authService: AuthService,
    private readonly readNetwork?: ReadAuthNetwork,
  ) {}

  async login(req: Request, res: Response): Promise<void> {
    try {
      const payload = loginBodySchema.parse(req.body ?? {});
      const result = await this.authService.login(payload, this.networkOf(req));
      setSessionCookie(req, res, result.token, result.expiresAt);
      res.status(200).json({
        ok: true,
        data: {
          user: result.user,
          expiresAt: result.expiresAt,
        },
      });
    } catch (error) {
      clearSessionCookie(req, res);
      this.handleError(error, res, 'login');
    }
  }

  async session(req: Request, res: Response): Promise<void> {
    try {
      // design 4.6: khi cookie xem-thu khong rong thi token hieu luc la phien
      // xem-thu. Neu phien do khong con/het han thi xoa cookie do trong response
      // va tra loi cho kpi_session that — khong bao gio xoa kpi_session vi loi
      // cua phien xem-thu.
      const cookies = getRequestCookies(req);
      const viewAsToken = `${cookies[VIEW_AS_COOKIE_NAME] ?? ''}`.trim();
      const realToken = cookies[SESSION_COOKIE_NAME] ?? '';

      let result = await this.authService.restoreSession(viewAsToken || realToken);

      if (viewAsToken && !result.user) {
        clearViewAsCookie(req, res);
        result = await this.authService.restoreSession(realToken);
      }

      if (result.clearCookie) {
        clearSessionCookie(req, res);
      }

      const user = result.user;
      const viewAs = user && result.viewAsBy ? { username: user.username, name: user.name } : null;
      res.status(200).json({
        ok: true,
        data: {
          user,
          expiresAt: result.expiresAt,
          viewAs,
          viewAsBy: viewAs ? result.viewAsBy : null,
        },
      });
    } catch (error) {
      this.handleError(error, res, 'restore session');
    }
  }

  async logout(req: Request, res: Response): Promise<void> {
    try {
      const token = getSessionTokenFromRequest(req);
      await this.authService.logout(token, this.networkOf(req));
      clearSessionCookie(req, res);
      res.status(200).json({ ok: true, data: {} });
    } catch (error) {
      this.handleError(error, res, 'logout');
    }
  }

  async listAccounts(req: Request, res: Response): Promise<void> {
    try {
      const result = await this.authService.listAccounts(getSessionTokenFromRequest(req));
      res.status(200).json({ ok: true, data: result });
    } catch (error) {
      this.handleError(error, res, 'list accounts');
    }
  }

  async createAccount(req: Request, res: Response): Promise<void> {
    try {
      const payload = createAccountBodySchema.parse(req.body ?? {});
      const result = await this.authService.createAccount(
        getSessionTokenFromRequest(req),
        payload,
        this.networkOf(req),
      );
      res.status(201).json({ ok: true, data: result });
    } catch (error) {
      this.handleError(error, res, 'create account');
    }
  }

  async updateAccount(req: Request, res: Response): Promise<void> {
    try {
      const payload = updateAccountBodySchema.parse(req.body ?? {});
      const result = await this.authService.updateAccount(
        getSessionTokenFromRequest(req),
        `${req.params.username ?? ''}`,
        payload,
        this.networkOf(req),
      );
      res.status(200).json({ ok: true, data: result });
    } catch (error) {
      this.handleError(error, res, 'update account');
    }
  }

  async setAccountPassword(req: Request, res: Response): Promise<void> {
    try {
      const payload = setPasswordBodySchema.parse(req.body ?? {});
      const result = await this.authService.setAccountPassword(
        getSessionTokenFromRequest(req),
        {
          username: `${req.params.username ?? ''}`.trim(),
          password: payload.password,
        },
        this.networkOf(req),
      );
      res.status(200).json({ ok: true, data: result });
    } catch (error) {
      this.handleError(error, res, 'set account password');
    }
  }

  async deleteAccount(req: Request, res: Response): Promise<void> {
    try {
      const result = await this.authService.deleteAccount(
        getSessionTokenFromRequest(req),
        `${req.params.username ?? ''}`.trim(),
        this.networkOf(req),
      );
      res.status(200).json({ ok: true, data: result });
    } catch (error) {
      this.handleError(error, res, 'delete account');
    }
  }

  async restoreAccount(req: Request, res: Response): Promise<void> {
    try {
      const result = await this.authService.restoreAccount(
        getSessionTokenFromRequest(req),
        `${req.params.username ?? ''}`.trim(),
        this.networkOf(req),
      );
      res.status(200).json({ ok: true, data: result });
    } catch (error) {
      this.handleError(error, res, 'restore account');
    }
  }

  async changeOwnPassword(req: Request, res: Response): Promise<void> {
    try {
      const payload = changeOwnPasswordBodySchema.parse(req.body ?? {});
      const result = await this.authService.changeOwnPassword(
        getSessionTokenFromRequest(req),
        payload,
        this.networkOf(req),
      );
      setSessionCookie(req, res, result.token, result.expiresAt);
      res.status(200).json({
        ok: true,
        data: {
          account: result.account,
          expiresAt: result.expiresAt,
        },
      });
    } catch (error) {
      this.handleError(error, res, 'change password');
    }
  }

  private networkOf(req: Request): AuthNetworkContext | undefined {
    return this.readNetwork ? this.readNetwork(req) : undefined;
  }

  private handleError(error: unknown, res: Response, context: string): void {
    if (error instanceof ZodError) {
      res.status(400).json({
        ok: false,
        error: {
          code: 'validation_error',
          message: `Invalid request for ${context}.`,
          details: error.flatten(),
        },
      });
      return;
    }

    if (error instanceof AuthHttpError) {
      res.status(error.statusCode).json({
        ok: false,
        error: {
          code: error.code,
          message: error.message,
          ...(error.extras ?? {}),
        },
      });
      return;
    }

    res.status(500).json({
      ok: false,
      error: {
        code: 'internal_error',
        message: `Failed to ${context}.`,
      },
    });
  }
}
