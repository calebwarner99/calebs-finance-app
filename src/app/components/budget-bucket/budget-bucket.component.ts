import { Component, computed, inject, input, output, Signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { BucketEntry, Report } from '../../models/report.model';
import { Step } from '../../models/workflow.model';
import { DataService } from '../../core/data/data.service';
import { NumericInputDirective } from '../../shared/directives/numeric-input.directive';
import { ceilNonNegative, formatCurrency } from '../../shared/utils/finance.utils';

interface BucketView {
    key: string;
    label: string;
    actualSpent: number;
    scaledTarget: number;
    withinBudget: boolean;
}

@Component({
    selector: 'app-budget-bucket',
    standalone: true,
    imports: [FormsModule, NumericInputDirective],
    templateUrl: './budget-bucket.component.html',
})
export class BudgetBucketComponent {
    readonly step = input.required<Step>();
    readonly reportSignal = input.required<Signal<Report | null>>();
    readonly readonly = input(false);

    readonly complete = output<void>();
    readonly update = output<Partial<Report>>();

    private readonly dataService = inject(DataService);
    private readonly activeReport = this.dataService.getActiveReportSignal();

    readonly bucketViews = computed((): BucketView[] => {
        const report = this.activeReport();
        if (!report) {
            return [];
        }

        return Object.entries(report.buckets).map(([key, entry]) => ({
            key,
            label: entry.label,
            actualSpent: entry.actualSpent,
            scaledTarget: entry.budgetTarget,
            withinBudget: entry.actualSpent <= entry.budgetTarget,
        }));
    });

    protected readonly formatCurrency = formatCurrency;

    onSpentChange(key: string, value: number): void {
        this.persistBucket(key, { actualSpent: ceilNonNegative(value) });
    }

    private persistBucket(key: string, patch: Partial<BucketEntry>): void {
        const report = this.activeReport();
        if (!report) {
            return;
        }

        const existing = report.buckets[key] ?? {
            budgetTarget: 0,
            actualSpent: 0,
            label: key,
            type: 'number' as const,
        };

        const buckets = {
            ...report.buckets,
            [key]: { ...existing, ...patch },
        };
        this.dataService.updateActiveReport({ buckets });
        this.update.emit({ buckets });
    }
}
