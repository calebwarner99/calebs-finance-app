import { Injectable, Signal, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import {
    BudgetAppState,
    BudgetTemplate,
    Report,
    SeedData,
} from '../../models/report.model';
import { Step } from '../../models/workflow.model';
import { generateReportName } from '../../shared/utils/finance.utils';

const STORAGE_KEY = 'budgetApp';
const LOCAL_STORAGE_DEBOUNCE_MS = 100;
const BACKEND_DEBOUNCE_MS = 500;

@Injectable({ providedIn: 'root' })
export class DataService {
    private readonly http = inject(HttpClient);

    private readonly reportsSignal = signal<Report[]>([]);
    private readonly activeReportIdSignal = signal<string | null>(null);
    private readonly workflowConfigSignal = signal<Step[] | null>(null);

    private localSaveTimer: ReturnType<typeof setTimeout> | null = null;
    private backendSaveTimer: ReturnType<typeof setTimeout> | null = null;
    private initialized = false;

    readonly activeReportSignal: Signal<Report | null> = computed(() => {
        const id = this.activeReportIdSignal();
        return this.reportsSignal().find((r) => r.reportId === id) ?? null;
    });

    readonly sortedReportsSignal: Signal<Report[]> = computed(() =>
        [...this.reportsSignal()].sort(
            (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
        ),
    );

    getReportsSignal(): Signal<Report[]> {
        return this.sortedReportsSignal;
    }

    getActiveReportSignal(): Signal<Report | null> {
        return this.activeReportSignal;
    }

    getWorkflowConfigSignal(): Signal<Step[] | null> {
        return this.workflowConfigSignal.asReadonly();
    }

    async loadSeedData(): Promise<void> {
        const stored = this.readFromStorage();
        if (stored && stored.reports.length > 0) {
            this.applyState(stored);
            this.initialized = true;
            this.scheduleBackendSave();
            return;
        }

        const seed = await firstValueFrom(this.http.get<SeedData>('/api/budget-data'));
        let reports = (seed.reports ?? []).map((r) => this.normalizeReport(r));
        let activeReportId = seed.activeReportId;

        if (reports.length === 0) {
            const now = new Date().toISOString();
            const month = now.slice(0, 7);
            const defaultReport = await this.buildNewReport({
                startMonth: month,
                endMonth: month,
                name: generateReportName(month, month),
            });
            reports = [defaultReport];
            activeReportId = defaultReport.reportId;
        } else if (!activeReportId) {
            activeReportId = reports[0].reportId;
        }

        this.reportsSignal.set(reports);
        this.activeReportIdSignal.set(activeReportId);
        this.persistLocalStorage();
        this.scheduleBackendSave();
        this.initialized = true;
    }

    setWorkflowConfig(config: Step[]): void {
        this.workflowConfigSignal.set(config);
        if (this.initialized) {
            this.scheduleSave();
        }
    }

    async createNewReport(params: {
        startMonth: string;
        endMonth: string;
        name?: string;
    }): Promise<Report> {
        const report = await this.buildNewReport(params);
        this.reportsSignal.update((reports) => [report, ...reports]);
        this.activeReportIdSignal.set(report.reportId);
        this.scheduleSave();
        return report;
    }

    setActiveReport(reportId: string): void {
        if (!this.reportsSignal().some((r) => r.reportId === reportId)) {
            return;
        }
        this.activeReportIdSignal.set(reportId);
        this.scheduleSave();
    }

    updateReport(reportId: string, patch: Partial<Report>): void {
        const now = new Date().toISOString();
        this.reportsSignal.update((reports) =>
            reports.map((report) =>
                report.reportId === reportId
                    ? { ...report, ...patch, modifiedAt: now }
                    : report,
            ),
        );
        this.scheduleSave();
    }

    updateActiveReport(patch: Partial<Report>): void {
        const active = this.activeReportSignal();
        if (!active) {
            return;
        }
        this.updateReport(active.reportId, patch);
    }

    updateActiveReportCompletions(stepId: string, completed: boolean): void {
        const active = this.activeReportSignal();
        if (!active) {
            return;
        }
        const completions = {
            ...active['workflow-completions'],
            [stepId]: completed,
        };
        this.updateReport(active.reportId, { 'workflow-completions': completions });
    }

    deleteReport(reportId: string): void {
        const remaining = this.reportsSignal().filter((r) => r.reportId !== reportId);
        this.reportsSignal.set(remaining);

        if (this.activeReportIdSignal() === reportId) {
            const next = remaining.length > 0 ? remaining[0].reportId : null;
            this.activeReportIdSignal.set(next);
        }
        this.scheduleSave();
    }

    saveNow(): void {
        if (this.localSaveTimer) {
            clearTimeout(this.localSaveTimer);
            this.localSaveTimer = null;
        }
        if (this.backendSaveTimer) {
            clearTimeout(this.backendSaveTimer);
            this.backendSaveTimer = null;
        }
        this.persistLocalStorage();
        void this.persistBackend();
    }

    exportReports(): string {
        return JSON.stringify(
            {
                reports: this.reportsSignal(),
                activeReportId: this.activeReportIdSignal(),
            },
            null,
            2,
        );
    }

    importReports(jsonString: string): void {
        const parsed = JSON.parse(jsonString) as SeedData;
        if (!Array.isArray(parsed.reports)) {
            throw new Error('Invalid import: reports array required');
        }
        this.reportsSignal.set(parsed.reports.map((r) => this.normalizeReport(r)));
        this.activeReportIdSignal.set(parsed.activeReportId ?? parsed.reports[0]?.reportId ?? null);
        this.scheduleSave();
    }

    private async buildNewReport(params: {
        startMonth: string;
        endMonth: string;
        name?: string;
    }): Promise<Report> {
        const template = await firstValueFrom(
            this.http.get<BudgetTemplate>('/api/budget-template'),
        );
        const steps = await this.getWorkflowSteps();
        const now = new Date().toISOString();
        const name =
            params.name?.trim() ||
            generateReportName(params.startMonth, params.endMonth);

        const accounts: Report['accounts'] = {};
        for (const [key, entry] of Object.entries(template.accounts)) {
            accounts[key] = {
                value: 0,
                label: entry.label,
                type: 'number',
            };
        }

        const liabilities: Report['liabilities'] = {};
        for (const [key, entry] of Object.entries(template.liabilities)) {
            liabilities[key] = {
                value: 0,
                label: entry.label,
                type: 'number',
            };
        }

        const buckets: Report['buckets'] = {};
        for (const [key, entry] of Object.entries(template.buckets)) {
            buckets[key] = {
                budgetTarget: entry.monthlyTarget,
                actualSpent: 0,
                label: entry.label,
                type: 'number',
            };
        }

        const workflowCompletions: Record<string, boolean> = {};
        for (const step of steps) {
            workflowCompletions[step.id] = false;
        }

        return {
            reportId: crypto.randomUUID(),
            name,
            startMonth: params.startMonth,
            endMonth: params.endMonth,
            createdAt: now,
            modifiedAt: now,
            accounts,
            liabilities,
            buckets,
            'workflow-completions': workflowCompletions,
            notes: '',
        };
    }

    private async getWorkflowSteps(): Promise<Step[]> {
        const config = this.workflowConfigSignal();
        if (config && config.length > 0) {
            return config;
        }
        return firstValueFrom(this.http.get<Step[]>('/api/budget-workflow'));
    }

    private normalizeReport(report: Report & { checklist?: Record<string, boolean> }): Report {
        const normalized = { ...report };

        if (!normalized['workflow-completions']) {
            const completions: Record<string, boolean> = {};
            if (report.checklist) {
                for (const [key, value] of Object.entries(report.checklist)) {
                    completions[key] = value;
                }
            }
            normalized['workflow-completions'] = completions;
        }

        delete (normalized as { checklist?: Record<string, boolean> }).checklist;

        for (const [key, entry] of Object.entries(normalized.accounts ?? {})) {
            if (!entry.label) {
                normalized.accounts[key] = {
                    ...entry,
                    label: key,
                    type: 'number',
                };
            }
        }

        for (const [key, entry] of Object.entries(normalized.liabilities ?? {})) {
            if (!entry.label) {
                normalized.liabilities[key] = {
                    ...entry,
                    label: key,
                    type: 'number',
                };
            }
        }

        for (const [key, entry] of Object.entries(normalized.buckets ?? {})) {
            if (!entry.label) {
                normalized.buckets[key] = {
                    ...entry,
                    label: key,
                    type: 'number',
                };
            }
        }

        if (normalized.notes === undefined) {
            normalized.notes = '';
        }

        return normalized;
    }

    private readFromStorage(): BudgetAppState | null {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (!raw) {
                return null;
            }
            const state = JSON.parse(raw) as BudgetAppState;
            return {
                ...state,
                reports: (state.reports ?? []).map((r) => this.normalizeReport(r)),
            };
        } catch {
            return null;
        }
    }

    private applyState(state: BudgetAppState): void {
        this.workflowConfigSignal.set((state.workflowConfig as Step[]) ?? null);
        this.reportsSignal.set(state.reports ?? []);
        this.activeReportIdSignal.set(state.activeReportId ?? null);
    }

    private scheduleSave(): void {
        this.scheduleLocalStorageSave();
        this.scheduleBackendSave();
    }

    private scheduleLocalStorageSave(): void {
        if (this.localSaveTimer) {
            clearTimeout(this.localSaveTimer);
        }
        this.localSaveTimer = setTimeout(() => {
            this.persistLocalStorage();
            this.localSaveTimer = null;
        }, LOCAL_STORAGE_DEBOUNCE_MS);
    }

    private scheduleBackendSave(): void {
        if (this.backendSaveTimer) {
            clearTimeout(this.backendSaveTimer);
        }
        this.backendSaveTimer = setTimeout(() => {
            void this.persistBackend();
            this.backendSaveTimer = null;
        }, BACKEND_DEBOUNCE_MS);
    }

    private persistLocalStorage(): void {
        const state: BudgetAppState = {
            workflowConfig: this.workflowConfigSignal(),
            reports: this.reportsSignal(),
            activeReportId: this.activeReportIdSignal(),
            lastSavedAt: new Date().toISOString(),
        };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    }

    private async persistBackend(): Promise<void> {
        const payload: SeedData = {
            reports: this.reportsSignal(),
            activeReportId: this.activeReportIdSignal(),
        };
        try {
            await firstValueFrom(this.http.post('/api/budget-data', payload));
        } catch (err) {
            console.error('Failed to persist budget data to backend:', err);
        }
    }
}
