import { Type } from '@angular/core';
import { BudgetBucketCsvComponent } from '../../components/budget-bucket-csv/budget-bucket-csv.component';
import { FinalSummaryComponent } from '../../components/final-summary/final-summary.component';
import { LiabilitiesComponent } from '../../components/liabilities/liabilities.component';
import { NetWorthComponent } from '../../components/net-worth/net-worth.component';
import { TodoComponent } from '../../components/todo/todo.component';
import { TotalsComponent } from '../../components/totals/totals.component';
import { AssetsComponent } from '../../components/assets/assets.component';
import { NotesComponent } from '../../components/notes/notes.component';

export const COMPONENT_REGISTRY: Record<string, Type<unknown>> = {
    "AssetsComponent": AssetsComponent,
    "NetWorthComponent": NetWorthComponent,
    "LiabilitiesComponent": LiabilitiesComponent,
    "BudgetBucketCsvComponent": BudgetBucketCsvComponent,
    "TodoComponent": TodoComponent,
    "NotesComponent": NotesComponent,
    "TotalsComponent": TotalsComponent,
    "FinalSummaryComponent": FinalSummaryComponent,
};

export type WorkflowStepComponentKey = keyof typeof COMPONENT_REGISTRY;
