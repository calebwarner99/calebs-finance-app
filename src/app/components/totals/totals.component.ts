import { Component, Signal, computed, input } from '@angular/core';
import { Report } from '../../models/report.model';
import { computeNetWorth, formatCurrency } from '../../shared/utils/finance.utils';

@Component({
    selector: 'app-totals',
    standalone: true,
    templateUrl: './totals.component.html',
})
export class TotalsComponent {
    readonly reportSignal = input.required<Signal<Report | null>>();

    readonly netWorth = computed(() => {
        const report = this.reportSignal()();
        return report ? computeNetWorth(report) : 0;
    });

    protected readonly formatCurrency = formatCurrency;
}
