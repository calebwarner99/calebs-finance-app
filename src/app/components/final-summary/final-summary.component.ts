import {
    Component,
    Injector,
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
import { computeNetWorth, formatCurrency, monthCount } from '../../shared/utils/finance.utils';

interface SummaryBucket {
    label: string;
    actualSpent: number;
    scaledTarget: number;
    withinBudget: boolean;
}

interface ChecklistItem {
    label: string;
    checked: boolean;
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
    private readonly injector = inject(Injector);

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
        return Object.entries(report.buckets).map(([, entry]) => ({
            label: entry.label,
            actualSpent: entry.actualSpent,
            scaledTarget: entry.budgetTarget * months,
            withinBudget: entry.actualSpent <= entry.budgetTarget * months,
        }));
    });

    readonly checklistItems = computed((): ChecklistItem[] => {
        const steps = this.workflowService.getStepsSignal()();
        const completion = this.workflowService.getCompletionSignal()();
        const todoStep = steps.find((s) => s.id === 'todo');
        if (!todoStep) {
            return [];
        }

        return todoStep.fields.map((field) => ({
            label: field.label,
            checked: completion[field.key] === true || completion[todoStep.id] === true,
        }));
    });

    readonly canMarkComplete = computed(() => {
        const completion = this.workflowService.getCompletionSignal()();
        return this.workflowService
            .getStepsSignal()()
            .filter((step) => !step.allowSkip && step.component !== 'FinalSummaryComponent')
            .every((step) => completion[step.id] === true);
    });

    readonly allStepsComplete = computed(() => {
        const completion = this.workflowService.getCompletionSignal()();
        return this.workflowService
            .getStepsSignal()()
            .every((step) => completion[step.id] === true);
    });

    protected readonly formatCurrency = formatCurrency;

    markComplete(): void {
        this.workflowService.markWorkflowComplete();
    }

    onGenerateExcelReport(): void {
        const report = this.dataService.getActiveReportSignal()();
        if (!report) {
            return;
        }
        const steps = this.workflowService.getStepsSignal()();
        void import('../../core/export/excel-report.service')
            .then(({ ExcelReportService }) => {
                this.injector.get(ExcelReportService).generateReportExcel(report, steps);
            })
            .catch((err) => {
                console.error(err);
            });
    }

    async copyJson(): Promise<void> {
        const json = this.dataService.exportReports();
        await navigator.clipboard.writeText(json);
        this.export.emit(json);
        this.copied.set(true);
        setTimeout(() => this.copied.set(false), 2000);
    }
}
