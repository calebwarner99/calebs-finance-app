import { Type } from '@angular/core';
import { BudgetBucketComponent } from '../../components/budget-bucket/budget-bucket.component';
import { FinalSummaryComponent } from '../../components/final-summary/final-summary.component';
import { LiabilitiesComponent } from '../../components/liabilities/liabilities.component';
import { NetWorthComponent } from '../../components/net-worth/net-worth.component';
import { TodoComponent } from '../../components/todo/todo.component';
import { TotalsComponent } from '../../components/totals/totals.component';

export const COMPONENT_REGISTRY: Record<string, Type<unknown>> = {
    "NetWorthComponent": NetWorthComponent,
    "LiabilitiesComponent": LiabilitiesComponent,
    "BudgetBucketComponent": BudgetBucketComponent,
    "TodoComponent": TodoComponent,
    "TotalsComponent": TotalsComponent,
    "FinalSummaryComponent": FinalSummaryComponent,
};

export type WorkflowStepComponentKey = keyof typeof COMPONENT_REGISTRY;
