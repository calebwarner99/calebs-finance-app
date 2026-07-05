import { Component, computed, inject, input, output, Signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { BucketEntry, Report } from '../../models/report.model';
import { Step } from '../../models/workflow.model';
import { DataService } from '../../core/data/data.service';
import { BudgetTargets } from '../../models/budget.model';
import { NumericInputDirective } from '../../shared/directives/numeric-input.directive';
import { ceilNonNegative, formatCurrency, monthCount } from '../../shared/utils/finance.utils';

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
    readonly budgetTargets = input<BudgetTargets | null>(null);

    readonly complete = output<void>();
    readonly update = output<Partial<Report>>();

    private readonly dataService = inject(DataService);

    readonly months = computed(() => {
        const report = this.reportSignal()();
        if (!report) {
            return 1;
        }
        return monthCount(report.startMonth, report.endMonth);
    });

    readonly bucketViews = computed((): BucketView[] => {
        const report = this.reportSignal()();
        const targets = this.budgetTargets() ?? this.dataService.getBudgetTargetsSignal()();
        if (!report) {
            return [];
        }

        return this.step().fields.map((field) => {
            const entry = report.buckets[field.key];
            const monthlyTarget =
                entry?.budgetTarget ??
                targets?.buckets[field.key]?.monthlyTarget ??
                0;
            const actualSpent = entry?.actualSpent ?? 0;
            const scaledTarget = monthlyTarget;

            return {
                key: field.key,
                label: field.label,
                actualSpent,
                scaledTarget,
                withinBudget: actualSpent <= scaledTarget,
            };
        });
    });
    

    protected readonly formatCurrency = formatCurrency;

    onSpentChange(key: string, value: number): void {
        this.persistBucket(key, { actualSpent: ceilNonNegative(value) });
    }

    private persistBucket(key: string, patch: Partial<BucketEntry>): void {
        const report = this.reportSignal()();
        if (!report) {
            return;
        }

        const existing = report.buckets[key] ?? {
            budgetTarget:
                this.budgetTargets()?.buckets[key]?.monthlyTarget ??
                this.dataService.getBudgetTargetsSignal()()?.buckets[key]?.monthlyTarget ??
                0,
            actualSpent: 0,
        };

        const buckets = {
            ...report.buckets,
            [key]: { ...existing, ...patch },
        };
        this.dataService.updateActiveReport({ buckets });
        this.update.emit({ buckets });
    }
}
