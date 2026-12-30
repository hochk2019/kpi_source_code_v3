import { useMemo } from 'react';

export function canEditKpiRules(auth) {
    return auth?.role === 'admin' && auth.permissions?.rulesEdit === true && !auth.viewAs;
}

/**
 * Custom hook to extract and manage KPI Calculator user permissions.
 * Abstracts the permission checks out from the heavy UI components.
 * 
 * @param {Object} auth - The raw authorization object.
 * @returns {Object} An object containing the unified permissions flags.
 */
export function useKpiPermissions(auth) {
    // CQ-002: Single useMemo to avoid re-render from effectiveAuth object reference changes
    return useMemo(() => {
        const effectiveAuth = auth || { username: 'guest', role: 'viewer', permissions: {} };
        const permissions = effectiveAuth.permissions || {};
        return {
            effectiveAuth,
            canImportEdit: !!permissions.importEdit,
            canImportUpload: !!permissions.importUpload,
            canMstEdit: !!permissions.mstEdit,
            canRulesEdit: canEditKpiRules(effectiveAuth),
            canTeamsEdit: !!permissions.teamsEdit,
            canExportReports: permissions.reportsExport !== false,
            canManageSync: !!permissions.syncManage,
            canManageAlerts: !!permissions.alertsManage,
            canDataOverride: !!permissions.dataOverride || !!permissions.accountManage,
            canScheduleReports: !!permissions.reportsSchedule || !!permissions.accountManage,
        };
    }, [auth]);
}
