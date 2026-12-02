import { Injectable, Signal, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { CompletionMap, Step, StepData, StepDataMap } from '../../models/workflow.model';
import { DataService } from '../data/data.service';

export type Unsubscribe = () => void;

@Injectable({ providedIn: 'root' })
export class WorkflowService {
    private readonly http = inject(HttpClient);
    private readonly dataService = inject(DataService);

    private readonly stepsSignal = signal<Step[]>([]);
    private readonly currentStepSignal = signal<Step | null>(null);
    private readonly stepDataSignal = signal<StepDataMap>({});

    private readonly stepChangeCallbacks = new Set<(step: Step | null) => void>();

    readonly completionSignal: Signal<CompletionMap> = computed(() => {
        const report = this.dataService.getActiveReportSignal()();
        const steps = this.stepsSignal();
        const map: CompletionMap = {};
        for (const step of steps) {
            map[step.id] = report?.['workflow-completions']?.[step.id] ?? false;
        }
        return map;
    });

    getStepsSignal(): Signal<Step[]> {
        return this.stepsSignal.asReadonly();
    }

    getCurrentStepSignal(): Signal<Step | null> {
        return this.currentStepSignal.asReadonly();
    }

    getStepDataSignal(): Signal<StepDataMap> {
        return this.stepDataSignal.asReadonly();
    }

    getCompletionSignal(): Signal<CompletionMap> {
        return this.completionSignal;
    }

    async loadWorkflow(): Promise<void> {
        const steps = await firstValueFrom(this.http.get<Step[]>('/api/budget-workflow'));
        this.stepsSignal.set(steps);
        this.dataService.setWorkflowConfig(steps);
        this.syncCompletionsFromActiveReport(steps);

        if (steps.length > 0) {
            this.goToStep(steps[0].id);
        }
    }

    goToStep(id: string): void {
        const step = this.stepsSignal().find((s) => s.id === id) ?? null;
        this.currentStepSignal.set(step);
        this.notifyStepChange(step);
    }

    goToNext(): void {
        const current = this.currentStepSignal();
        if (!current?.next) {
            return;
        }
        this.goToStep(current.next);
    }

    goToPrev(): void {
        const current = this.currentStepSignal();
        if (!current) {
            return;
        }
        const steps = this.stepsSignal();
        const index = steps.findIndex((s) => s.id === current.id);
        if (index > 0) {
            this.goToStep(steps[index - 1].id);
        }
    }

    setStepData(stepId: string, data: StepData): void {
        this.stepDataSignal.update((map) => ({
            ...map,
            [stepId]: { ...map[stepId], ...data },
        }));
    }

    getStepData(stepId: string): StepData {
        return this.stepDataSignal()[stepId] ?? {};
    }

    markStepComplete(stepId: string, completed: boolean): void {
        this.dataService.updateActiveReportCompletions(stepId, completed);
    }

    markWorkflowComplete(): void {
        const report = this.dataService.getActiveReportSignal()();
        if (!report) {
            return;
        }
        const completions = { ...report['workflow-completions'] };
        for (const step of this.stepsSignal()) {
            if (step.allowSkip || step.component === 'FinalSummaryComponent') {
                completions[step.id] = true;
            }
        }
        this.dataService.updateActiveReport({ 'workflow-completions': completions });
    }

    resetWorkflow(): void {
        this.stepDataSignal.set({});
        this.syncCompletionsFromActiveReport(this.stepsSignal());
        const steps = this.stepsSignal();
        if (steps.length > 0) {
            this.goToStep(steps[0].id);
        }
    }

    onStepChange(callback: (step: Step | null) => void): Unsubscribe {
        this.stepChangeCallbacks.add(callback);
        return () => this.stepChangeCallbacks.delete(callback);
    }

    private syncCompletionsFromActiveReport(steps: Step[]): void {
        const report = this.dataService.getActiveReportSignal()();
        if (!report) {
            return;
        }
        const completions = { ...report['workflow-completions'] };
        let changed = false;
        for (const step of steps) {
            if (!(step.id in completions)) {
                completions[step.id] = false;
                changed = true;
            }
        }
        if (changed) {
            this.dataService.updateActiveReport({ 'workflow-completions': completions });
        }
    }

    private notifyStepChange(step: Step | null): void {
        for (const callback of this.stepChangeCallbacks) {
            callback(step);
        }
    }
}
