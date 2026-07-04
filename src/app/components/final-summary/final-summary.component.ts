import {
    Component,
    Signal,
    computed,
    inject,
    input,
    output,
    signal,
} from '@angular/core';
import { Report } from '../../models/report.model';
import { DataService } from '../../core/data/data.service';
import { WorkflowService } from '../../core/workflow/workflow.service';
import {
    computeNetWorth,
    formatCurrency,
    monthCount,
} from '../../shared/utils/finance.utils';

interface SummaryBucket {
    label: string;
    actualSpent: number;
    scaledTarget: number;
    withinBudget: boolean;
}

@Component({
    selector: 'app-final-summary',
    standalone: true,
    templateUrl: './final-summary.component.html',
})
export class FinalSummaryComponent {
    readonly reportSignal = input.required<Signal<Report | null>>();

    readonly export = output<string>();

    private readonly dataService = inject(DataService);
    private readonly workflowService = inject(WorkflowService);

    readonly copied = signal(false);

    readonly netWorth = computed(() => {
        const report = this.reportSignal()();
        return report ? computeNetWorth(report) : 0;
    });

    readonly summaryBuckets = computed((): SummaryBucket[] => {
        const report = this.reportSignal()();
        if (!report) {
            return [];
        }
        const months = monthCount(report.startMonth, report.endMonth);
        return Object.entries(report.buckets).map(([key, entry]) => ({
            label: key.charAt(0).toUpperCase() + key.slice(1),
            actualSpent: entry.actualSpent,
            scaledTarget: entry.budgetTarget * months,
            withinBudget: entry.actualSpent <= entry.budgetTarget * months,
        }));
    });

    readonly checklistItems = computed(() => {
        const report = this.reportSignal()();
        if (!report) {
            return [];
        }
        return Object.entries(report.checklist).map(([key, checked]) => ({
            label: key.replace(/([A-Z])/g, ' $1').trim(),
            checked,
        }));
    });

    protected readonly formatCurrency = formatCurrency;

    markComplete(): void {
        const steps = this.workflowService.getStepsSignal()();
        for (const step of steps) {
            this.workflowService.markStepComplete(step.id, true);
        }
    }

    async copyJson(): Promise<void> {
        const json = this.dataService.exportReports();
        await navigator.clipboard.writeText(json);
        this.export.emit(json);
        this.copied.set(true);
        setTimeout(() => this.copied.set(false), 2000);
    }
}
