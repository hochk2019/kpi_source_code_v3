export interface LicenseException {
 legacyAgency?:string;
 taxCode: string; scope:'all'|'agency'|'direct'|'declaration'; agencyTaxCode?:string; agencyName?:string;
 declarationNo?:string; from:string; to?:string; codes:string[]; action:'include'|'exclude'; reason:string;
}
export interface LicensePolicyResult {
 sourceCodes:string[]; includedCodes:string[]; excludedCodes:string[]; pendingCodes:string[];
 decisions:Array<{code:string; status:'include'|'exclude'|'pending'; reason:string; points:number}>;
}
export function validateLicenseExceptions(license:unknown):string[];
export function hasLicenseHistory(timeline:unknown,from?:string):boolean;
export function evaluateLicensePolicy(row:object,rules:unknown):LicensePolicyResult;
export function evaluateStoredLicenses(row:object,rules:unknown):LicensePolicyResult;
export function previewLicenseRow<T extends object>(row:T,rules:unknown):T;
