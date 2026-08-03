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
    selector: 'app-assets',
    standalone: true,
    imports: [CommonModule, FormsModule, NumericInputDirective],
    templateUrl: './assets.component.html',
})
export class AssetsComponent {
    readonly step = input.required<Step>();
    readonly reportSignal = input.required<Signal<Report | null>>();

    readonly complete = output<void>();
    readonly update = output<Partial<Report>>();

    private readonly dataService = inject(DataService);

    readonly accountFields = computed(() => {
        const report = this.reportSignal()();
        if (!report) {
            return [];
        }
        return Object.entries(report.accounts).map(([key, entry]) => ({
            key,
            label: entry.label,
            type: entry.type,
        }));
    });

    getValue(key: string): number {
        return this.reportSignal()()?.accounts[key]?.value ?? 0;
    }

    onValueChange(key: string, value: number): void {
        this.persistAccount(key, { value: ceilNonNegative(value) });
    }

    private persistAccount(key: string, patch: Partial<NumericEntry>): void {
        const report = this.reportSignal()();
        if (!report) return;

        const accounts = {
            ...report.accounts,
            [key]: { ...report.accounts[key], value: 0, ...patch },
        };

        this.dataService.updateActiveReport({ accounts });
        this.update.emit({ accounts });
    }
}
