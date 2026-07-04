import { Injectable, Signal, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { CompletionMap, Step, StepData, StepDataMap } from '../../models/workflow.model';
import { DataService } from '../data/data.service';

export type Unsubscribe = () => void;

@Injectable({ providedIn: 'root' })
export class WorkflowService {
    private readonly stepsSignal = signal<Step[]>([]);
    private readonly currentStepSignal = signal<Step | null>(null);
    private readonly stepDataSignal = signal<StepDataMap>({});
    private readonly completionSignal = signal<CompletionMap>({});

    private readonly stepChangeCallbacks = new Set<(step: Step | null) => void>();

    constructor(
        private readonly http: HttpClient,
        private readonly dataService: DataService,
    ) {}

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
        return this.completionSignal.asReadonly();
    }

    async loadWorkflowFromAssets(path: string): Promise<void> {
        const steps = await firstValueFrom(this.http.get<Step[]>(path));
        this.stepsSignal.set(steps);
        this.dataService.setWorkflowConfig(steps);

        const completion: CompletionMap = {};
        for (const step of steps) {
            completion[step.id] = false;
        }
        this.completionSignal.set(completion);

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
        this.completionSignal.update((map) => ({
            ...map,
            [stepId]: completed,
        }));
    }

    resetWorkflow(): void {
        const steps = this.stepsSignal();
        const completion: CompletionMap = {};
        for (const step of steps) {
            completion[step.id] = false;
        }
        this.completionSignal.set(completion);
        this.stepDataSignal.set({});
        if (steps.length > 0) {
            this.goToStep(steps[0].id);
        }
    }

    onStepChange(callback: (step: Step | null) => void): Unsubscribe {
        this.stepChangeCallbacks.add(callback);
        return () => this.stepChangeCallbacks.delete(callback);
    }

    private notifyStepChange(step: Step | null): void {
        for (const callback of this.stepChangeCallbacks) {
            callback(step);
        }
    }
}
