import { Component, Signal, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NumericEntry, Report } from '../../models/report.model';
import { Step } from '../../models/workflow.model';
import { DataService } from '../../core/data/data.service';
import { NumericInputDirective } from '../../shared/directives/numeric-input.directive';
import { ceilNonNegative } from '../../shared/utils/finance.utils';

@Component({
    selector: 'app-liabilities',
    standalone: true,
    imports: [FormsModule, NumericInputDirective],
    templateUrl: './liabilities.component.html',
})
export class LiabilitiesComponent {
    readonly step = input.required<Step>();
    readonly reportSignal = input.required<Signal<Report | null>>();

    readonly complete = output<void>();
    readonly update = output<Partial<Report>>();

    private readonly dataService = inject(DataService);

    private readonly expandedNotes = signal<Record<string, boolean>>({});

    isNotesVisible(key: string): boolean {
        return this.expandedNotes()[key] || !!this.getNotes(key);
    }

    showNotesField(key: string): void {
        this.expandedNotes.update((map) => ({ ...map, [key]: true }));
    }

    getValue(key: string): number {
        return this.reportSignal()()?.liabilities[key]?.value ?? 0;
    }

    getNotes(key: string): string {
        return this.reportSignal()()?.liabilities[key]?.notes ?? '';
    }

    onValueChange(key: string, value: number): void {
        this.persist(key, { value: ceilNonNegative(value) });
    }

    onNotesChange(key: string, notes: string): void {
        this.persist(key, { notes });
    }

    private persist(key: string, patch: Partial<NumericEntry>): void {
        const report = this.reportSignal()();
        if (!report) {
            return;
        }
        const liabilities = {
            ...report.liabilities,
            [key]: { ...report.liabilities[key], value: 0, notes: '', ...patch },
        };
        this.dataService.updateActiveReport({ liabilities });
        this.update.emit({ liabilities });
    }
}
