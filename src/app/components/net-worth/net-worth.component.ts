import {
    Component,
    Signal,
    computed,
    inject,
    input,
    output,
    signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NumericEntry, Report } from '../../models/report.model';
import { Step } from '../../models/workflow.model';
import { DataService } from '../../core/data/data.service';
import { NumericInputDirective } from '../../shared/directives/numeric-input.directive';
import {
    ceilNonNegative,
    computeNetWorth,
    formatCurrency,
} from '../../shared/utils/finance.utils';
import { CommonModule } from '@angular/common';

@Component({
    selector: 'app-net-worth',
    standalone: true,
    imports: [CommonModule, FormsModule, NumericInputDirective],
    templateUrl: './net-worth.component.html',
})
export class NetWorthComponent {
    readonly step = input.required<Step>();
    readonly reportSignal = input.required<Signal<Report | null>>();

    readonly complete = output<void>();
    readonly update = output<Partial<Report>>();

    private readonly dataService = inject(DataService);

    private readonly expandedNotes = signal<Record<string, boolean>>({});

    readonly netWorth = computed(() => {
        const report = this.reportSignal()();
        return report ? computeNetWorth(report) : 0;
    });

    protected readonly formatCurrency = formatCurrency;

    getValue(key: string): number {
        return this.reportSignal()()?.accounts[key]?.value ?? 0;
    }

    getNotes(key: string): string {
        return this.reportSignal()()?.accounts[key]?.notes ?? '';
    }

    isNotesVisible(key: string): boolean {
        return this.expandedNotes()[key] || !!this.getNotes(key);
    }

    toggleNotes(key: string): void {
        this.expandedNotes.update((map) => ({ ...map, [key]: true }));
    }

    onValueChange(key: string, value: number): void {
        this.persistAccount(key, { value: ceilNonNegative(value) });
    }

    onNotesChange(key: string, notes: string): void {
        this.persistAccount(key, { notes });
    }

    private persistAccount(key: string, patch: Partial<NumericEntry>): void {
        const report = this.reportSignal()();
        if (!report) {
            return;
        }
        const accounts = {
            ...report.accounts,
            [key]: { ...report.accounts[key], value: 0, notes: '', ...patch },
        };
        this.dataService.updateActiveReport({ accounts });
        this.update.emit({ accounts });
    }
}
