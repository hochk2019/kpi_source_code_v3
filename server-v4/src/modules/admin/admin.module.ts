import { createDomainModule } from '../create-domain-module.js';

// admin-area-upgrade (design 9): module Quản trị — tình trạng hệ thống, nhật ký,
// truy cập, tài khoản và sao lưu. Nhóm route liệt kê mọi route của file design;
// từng task B1-B6/C/D nối dây phần runtime tương ứng.
export const adminModule = createDomainModule({
  id: 'admin',
  basePath: '/api/v4/admin',
  description: 'System status, audit log, access monitoring, accounts and backup administration.',
  schemaTargets: ['system_events', 'auth_accounts', 'auth_sessions', 'client_machines', 'backup_settings', 'backup_files'],
  routeGroups: [
    {
      name: 'status',
      routes: [
        { method: 'GET', path: '/overview', purpose: 'Read the whole system status view in one request.' },
        { method: 'GET', path: '/inbox', purpose: 'Read the notification inbox for the bell.' },
        { method: 'POST', path: '/check/run', purpose: 'Run the data check on demand.' },
        { method: 'GET', path: '/search', purpose: 'Search across declarations, staff and accounts.' },
      ],
    },
    {
      name: 'log',
      routes: [
        { method: 'GET', path: '/log', purpose: 'Read merged audit log pages.' },
        { method: 'GET', path: '/log/detail', purpose: 'Read one audit log item with changes and facts.' },
        { method: 'GET', path: '/log/export', purpose: 'Export the filtered audit log as CSV.' },
      ],
    },
    {
      name: 'access',
      routes: [
        { method: 'GET', path: '/access', purpose: 'Read sessions, machines and access summary.' },
        { method: 'GET', path: '/access/logins', purpose: 'Read login history pages from system events.' },
        { method: 'DELETE', path: '/sessions/:id', purpose: 'End a session remotely.' },
        { method: 'PATCH', path: '/machines/:ip', purpose: 'Label, block or unblock a client machine.' },
      ],
    },
    {
      name: 'accounts',
      routes: [
        { method: 'GET', path: '/accounts', purpose: 'List accounts of every status with permission diffs.' },
        { method: 'GET', path: '/accounts/:username', purpose: 'Read one account with sessions and recent activity.' },
      ],
    },
    {
      name: 'view-as',
      routes: [
        { method: 'POST', path: '/view-as', purpose: 'Start a read-only view-as session for another account.' },
        { method: 'POST', path: '/view-as/stop', purpose: 'Stop the current view-as session.' },
      ],
    },
    {
      name: 'backups',
      routes: [
        { method: 'GET', path: '/backups', purpose: 'List backup files with settings and restore state.' },
        { method: 'POST', path: '/backups', purpose: 'Run a manual backup.' },
        { method: 'PUT', path: '/backups/settings', purpose: 'Update backup schedule settings.' },
        { method: 'GET', path: '/backups/:id/download', purpose: 'Download one backup file.' },
        { method: 'POST', path: '/backups/upload', purpose: 'Upload a backup file.' },
        { method: 'POST', path: '/backups/:id/restore-preview', purpose: 'Preview a restore before running it.' },
        { method: 'POST', path: '/backups/:id/restore', purpose: 'Restore a backup file.' },
        { method: 'POST', path: '/backups/undo-restore', purpose: 'Undo the latest restore.' },
      ],
    },
  ],
});
