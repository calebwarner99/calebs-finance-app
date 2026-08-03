export interface NumericEntry {
    value: number;
    label: string;
    type: 'number';
}

export interface BucketEntry {
    budgetTarget: number;
    actualSpent: number;
    label: string;
    type: 'number';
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
    'workflow-completions': Record<string, boolean>;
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

export interface BudgetTemplate {
    accounts: Record<string, { label: string; type: 'number'; defaultValue: number }>;
    liabilities: Record<string, { label: string; type: 'number'; defaultValue: number }>;
    buckets: Record<string, { label: string; type: 'number'; monthlyTarget: number }>;
}
