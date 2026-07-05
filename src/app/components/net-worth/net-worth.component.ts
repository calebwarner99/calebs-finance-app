import { Component, Signal, computed, input } from '@angular/core';
import { Report } from '../../models/report.model';
import { Step } from '../../models/workflow.model';
import { computeNetWorth, formatCurrency } from '../../shared/utils/finance.utils';
import { CommonModule } from '@angular/common';

@Component({
    selector: 'app-net-worth',
    standalone: true,
    imports: [CommonModule],
    templateUrl: './net-worth.component.html',
})
export class NetWorthComponent {
    readonly step = input.required<Step>();
    readonly reportSignal = input.required<Signal<Report | null>>();

    readonly netWorth = computed(() => {
        const report = this.reportSignal()();
        return report ? computeNetWorth(report) : 0;
    });

    protected readonly formatCurrency = formatCurrency;
}
