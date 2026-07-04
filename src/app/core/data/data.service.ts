import { Injectable, Signal, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { BudgetTargets } from '../../models/budget.model';
import { BudgetAppState, Report, SeedData } from '../../models/report.model';
import { generateReportName } from '../../shared/utils/finance.utils';

const STORAGE_KEY = 'budgetApp';
const AUTOSAVE_DEBOUNCE_MS = 500;
const SEED_URL = '/assets/data/budget-data.json';
const BUDGET_TARGETS_URL = '/assets/data/budget.json';

@Injectable({ providedIn: 'root' })
export class DataService {
    private readonly http = inject(HttpClient);

    private readonly reportsSignal = signal<Report[]>([]);
    private readonly activeReportIdSignal = signal<string | null>(null);
    private readonly workflowConfigSignal = signal<unknown>(null);
    private readonly budgetTargetsSignal = signal<BudgetTargets | null>(null);

    private saveTimer: ReturnType<typeof setTimeout> | null = null;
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

    getBudgetTargetsSignal(): Signal<BudgetTargets | null> {
        return this.budgetTargetsSignal;
    }

    async loadSeedData(): Promise<void> {
        this.budgetTargetsSignal.set(await firstValueFrom(this.http.get<BudgetTargets>(BUDGET_TARGETS_URL)));

        const stored = this.readFromStorage();
        if (stored && stored.reports.length > 0) {
            this.applyState(stored);
            this.initialized = true;
            return;
        }

        const seed = await firstValueFrom(this.http.get<SeedData>(SEED_URL));
        const reports = seed.reports.length > 0 ? seed.reports : [];
        let activeReportId = seed.activeReportId;

        if (reports.length === 0) {
            const now = new Date().toISOString();
            const month = now.slice(0, 7);
            const defaultReport = await this.buildNewReport({
                startMonth: month,
                endMonth: month,
                name: generateReportName(month, month),
            });
            reports.push(defaultReport);
            activeReportId = defaultReport.reportId;
        } else if (!activeReportId) {
            activeReportId = reports[0].reportId;
        }

        this.reportsSignal.set(reports);
        this.activeReportIdSignal.set(activeReportId);
        this.persistNow();
        this.initialized = true;
    }

    setWorkflowConfig(config: unknown): void {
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
        if (this.saveTimer) {
            clearTimeout(this.saveTimer);
            this.saveTimer = null;
        }
        this.persistNow();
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
        this.reportsSignal.set(parsed.reports);
        this.activeReportIdSignal.set(parsed.activeReportId ?? parsed.reports[0]?.reportId ?? null);
        this.persistNow();
    }

    private async buildNewReport(params: {
        startMonth: string;
        endMonth: string;
        name?: string;
    }): Promise<Report> {
        const targets = this.budgetTargetsSignal();
        const now = new Date().toISOString();
        const name =
            params.name?.trim() ||
            generateReportName(params.startMonth, params.endMonth);

        const buckets: Report['buckets'] = {};
        if (targets) {
            for (const [key, bucket] of Object.entries(targets.buckets)) {
                buckets[key] = {
                    budgetTarget: bucket.monthlyTarget,
                    actualSpent: 0,
                    notes: '',
                };
            }
        }

        return {
            reportId: crypto.randomUUID(),
            name,
            startMonth: params.startMonth,
            endMonth: params.endMonth,
            createdAt: now,
            modifiedAt: now,
            accounts: {
                checking: { value: 0, notes: '' },
                savings: { value: 0, notes: '' },
                brokerage: { value: 0, notes: '' },
                roth: { value: 0, notes: '' },
                hsa: { value: 0, notes: '' },
            },
            liabilities: {
                creditCards: { value: 0, notes: '' },
                loans: { value: 0, notes: '' },
            },
            buckets,
            checklist: {
                bankStatements: false,
                creditCard: false,
            },
            notes: '',
        };
    }

    private readFromStorage(): BudgetAppState | null {
        try {
            const raw = localStorage.getItem(STORAGE_KEY);
            if (!raw) {
                return null;
            }
            return JSON.parse(raw) as BudgetAppState;
        } catch {
            return null;
        }
    }

    private applyState(state: BudgetAppState): void {
        this.workflowConfigSignal.set(state.workflowConfig ?? null);
        this.reportsSignal.set(state.reports ?? []);
        this.activeReportIdSignal.set(state.activeReportId ?? null);
    }

    private scheduleSave(): void {
        if (this.saveTimer) {
            clearTimeout(this.saveTimer);
        }
        this.saveTimer = setTimeout(() => {
            this.persistNow();
            this.saveTimer = null;
        }, AUTOSAVE_DEBOUNCE_MS);
    }

    private persistNow(): void {
        const state: BudgetAppState = {
            workflowConfig: this.workflowConfigSignal(),
            reports: this.reportsSignal(),
            activeReportId: this.activeReportIdSignal(),
            lastSavedAt: new Date().toISOString(),
        };
        localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    }
}
