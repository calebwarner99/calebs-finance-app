export interface NumericEntry {
    value: number;
    notes: string;
}

export interface BucketEntry {
    budgetTarget: number;
    actualSpent: number;
    notes: string;
}

export interface Report {
    reportId: string;
    name: string;
    startMonth: string;
    endMonth: string;
    createdAt: string;
    modifiedAt: string;
    accounts: Record<string, NumericEntry>;
    liabilities: Record<string, NumericEntry>;
    buckets: Record<string, BucketEntry>;
    checklist: Record<string, boolean>;
    notes: string;
}

export interface BudgetAppState {
    workflowConfig: unknown;
    reports: Report[];
    activeReportId: string | null;
    lastSavedAt: string | null;
}

export interface SeedData {
    reports: Report[];
    activeReportId: string | null;
}
