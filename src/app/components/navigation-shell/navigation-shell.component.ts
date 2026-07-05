import {
    AfterViewInit,
    Component,
    ComponentRef,
    OnDestroy,
    Type,
    ViewChild,
    ViewContainerRef,
    computed,
    inject,
    signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Step } from '../../models/workflow.model';
import { DataService } from '../../core/data/data.service';
import { WorkflowService } from '../../core/workflow/workflow.service';
import { COMPONENT_REGISTRY } from '../../core/workflow/component-registry';
import { formatReportLabel } from '../../shared/utils/finance.utils';

@Component({
    selector: 'app-navigation-shell',
    standalone: true,
    imports: [FormsModule],
    templateUrl: './navigation-shell.component.html',
})
export class NavigationShellComponent implements AfterViewInit, OnDestroy {
    @ViewChild('stepOutlet', { read: ViewContainerRef })
    stepOutlet!: ViewContainerRef;

    private readonly dataService = inject(DataService);
    private readonly workflowService = inject(WorkflowService);

    private componentRef: ComponentRef<unknown> | null = null;
    private stepChangeUnsub?: () => void;

    readonly steps = this.workflowService.getStepsSignal();
    readonly currentStep = this.workflowService.getCurrentStepSignal();
    readonly completion = this.workflowService.getCompletionSignal();
    readonly reports = this.dataService.getReportsSignal();
    readonly activeReport = this.dataService.getActiveReportSignal();

    readonly activeReportId = computed(() => this.activeReport()?.reportId ?? '');

    readonly showCreateModal = signal(false);
    readonly showDeleteConfirm = signal(false);
    readonly createError = signal('');

    newReportStart = '';
    newReportEnd = '';
    newReportName = '';

    protected readonly formatReportLabel = formatReportLabel;

    readonly canGoPrev = computed(() => {
        const current = this.currentStep();
        if (!current) {
            return false;
        }
        const index = this.steps().findIndex((s) => s.id === current.id);
        return index > 0;
    });

    readonly canGoNext = computed(() => !!this.currentStep()?.next);

    ngAfterViewInit(): void {
        this.loadStepComponent(this.currentStep());
        this.stepChangeUnsub = this.workflowService.onStepChange((step) => {
            this.loadStepComponent(step);
        });
    }

    ngOnDestroy(): void {
        this.stepChangeUnsub?.();
        this.destroyComponentRef();
    }

    onSelectReport(reportId: string): void {
        this.dataService.setActiveReport(reportId);
        this.workflowService.resetWorkflow();
    }

    goPrev(): void {
        this.workflowService.goToPrev();
    }

    goNext(): void {
        const current = this.currentStep();
        if (current) {
            this.workflowService.markStepComplete(current.id, true);
        }
        this.workflowService.goToNext();
    }

    goToStep(stepId: string): void {
        this.workflowService.goToStep(stepId);
    }

    openCreateModal(): void {
        const now = new Date();
        const month = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
        this.newReportStart = month;
        this.newReportEnd = month;
        this.newReportName = '';
        this.createError.set('');
        this.showCreateModal.set(true);
    }

    closeCreateModal(): void {
        this.showCreateModal.set(false);
    }

    async createReport(): Promise<void> {
        if (!this.newReportStart || !this.newReportEnd) {
            this.createError.set('Start month and end month are required.');
            return;
        }
        if (this.newReportStart > this.newReportEnd) {
            this.createError.set('Start month must be before or equal to end month.');
            return;
        }

        await this.dataService.createNewReport({
            startMonth: this.newReportStart,
            endMonth: this.newReportEnd,
            name: this.newReportName || undefined,
        });
        this.workflowService.resetWorkflow();
        this.closeCreateModal();
    }

    confirmDelete(): void {
        this.showDeleteConfirm.set(true);
    }

    cancelDelete(): void {
        this.showDeleteConfirm.set(false);
    }

    deleteReport(): void {
        const id = this.activeReportId();
        if (id) {
            this.dataService.deleteReport(id);
            this.workflowService.resetWorkflow();
        }
        this.showDeleteConfirm.set(false);
    }

    private loadStepComponent(step: Step | null): void {
        this.destroyComponentRef();
        if (!step || !this.stepOutlet) {
            return;
        }

        const componentClass = COMPONENT_REGISTRY[step.component] as Type<unknown> | undefined;
        if (!componentClass) {
            console.error(`Unknown component: ${step.component}`);
            return;
        }

        this.componentRef = this.stepOutlet.createComponent(componentClass);

        const instance = this.componentRef.instance as Record<string, unknown>;
        this.componentRef.setInput(
            'reportSignal',
            this.dataService.getActiveReportSignal(),
        );

        if (step.component !== 'FinalSummaryComponent' && step.component !== 'TotalsComponent') {
            this.componentRef.setInput('step', step);
        }

        if (step.component === 'BudgetBucketComponent') {
            this.componentRef.setInput(
                'budgetTargets',
                this.dataService.getBudgetTargetsSignal()(),
            );
        }

        if ('complete' in instance) {
            const completeEmitter = instance['complete'] as {
                subscribe: (fn: () => void) => { unsubscribe: () => void };
            };
            completeEmitter.subscribe(() => {
                this.workflowService.markStepComplete(step.id, true);
                this.workflowService.goToNext();
            });
        }

        // Ensure inputs are applied and component renders
        this.componentRef.changeDetectorRef.detectChanges();
    }

    private destroyComponentRef(): void {
        this.componentRef?.destroy();
        this.componentRef = null;
    }
}
