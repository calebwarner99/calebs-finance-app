export interface BudgetBucketTarget {
    label: string;
    monthlyTarget: number;
}

export interface BudgetTargets {
    version: number;
    currency: string;
    buckets: Record<string, BudgetBucketTarget>;
}
