import { Component, Signal, inject, input, output, signal } from '@angular/core';
import { BudgetBucketComponent } from '../budget-bucket/budget-bucket.component';
import { DataService } from '../../core/data/data.service';
import { Report } from '../../models/report.model';
import { Step } from '../../models/workflow.model';
import { formatBucketDisplay, roundToTwoDecimals } from '../../shared/utils/finance.utils';

interface PreviewRow {
    bucket: string;
    amount: number;
    exists: boolean;
}

@Component({
    selector: 'app-budget-bucket-csv',
    standalone: true,
    imports: [BudgetBucketComponent],
    templateUrl: './budget-bucket-csv.component.html',
})
export class BudgetBucketCsvComponent {
    readonly step = input.required<Step>();
    readonly reportSignal = input.required<Signal<Report | null>>();

    readonly complete = output<void>();
    readonly update = output<Partial<Report>>();

    private readonly dataService = inject(DataService);
    private readonly activeReport = this.dataService.getActiveReportSignal();

    readonly file = signal<File | null>(null);
    readonly preview = signal<PreviewRow[]>([]);
    readonly errors = signal<string[]>([]);
    readonly showModal = signal(false);
    readonly dragOver = signal(false);

    protected readonly formatBucketDisplay = formatBucketDisplay;

    onFileSelected(event: Event): void {
        const inputEl = event.target as HTMLInputElement;
        this.file.set(inputEl.files?.[0] ?? null);
    }

    onDrop(event: DragEvent): void {
        event.preventDefault();
        this.dragOver.set(false);
        const dropped = event.dataTransfer?.files?.[0];
        if (dropped?.name.toLowerCase().endsWith('.csv')) {
            this.file.set(dropped);
        }
    }

    onDragOver(event: DragEvent): void {
        event.preventDefault();
        this.dragOver.set(true);
    }

    onDragLeave(): void {
        this.dragOver.set(false);
    }

    async processCsv(): Promise<void> {
        const f = this.file();
        if (!f) {
            return;
        }

        const report = this.activeReport();
        if (!report) {
            return;
        }

        const text = await f.text();
        const rows = text
            .split('\n')
            .map((r) => r.trim())
            .filter((r) => r.length > 0);

        if (rows.length === 0) {
            this.errors.set(['CSV file is empty.']);
            this.preview.set([]);
            this.showModal.set(true);
            return;
        }

        const { amountIndex, bucketIndex, hasHeader } = this.resolveColumns(rows[0]);
        const dataRows = hasHeader ? rows.slice(1) : rows;

        const totals: Record<string, number> = {};
        const buckets = report.buckets;

        for (const row of dataRows) {
            const parts = parseCsvLine(row);
            const rawBucket = (parts[bucketIndex] ?? '').trim().toLowerCase();
            const rawAmount = parts[amountIndex] ?? '';

            const amount = Number(rawAmount);
            if (!Number.isFinite(amount) || !rawBucket) {
                continue;
            }

            totals[rawBucket] = roundToTwoDecimals((totals[rawBucket] ?? 0) + amount);
        }

        const previewRows = Object.entries(totals).map(([bucket, amount]) => {
            const exists = Object.keys(buckets)
                .map((k) => k.toLowerCase())
                .includes(bucket);
            return { bucket, amount: roundToTwoDecimals(amount), exists };
        });

        const unknown = previewRows.filter((r) => !r.exists).map((r) => r.bucket);
        const errors: string[] = [];
        if (unknown.length > 0) {
            errors.push(
                `Unknown buckets: ${unknown.map(formatBucketDisplay).join(', ')}`,
            );
        }
        if (previewRows.length === 0) {
            errors.push('No valid rows found in CSV.');
        }

        this.preview.set(previewRows);
        this.errors.set(errors);
        this.showModal.set(true);
    }

    accept(): void {
        const report = this.activeReport();
        if (!report) {
            return;
        }

        const csvAmounts = new Map<string, number>();
        for (const row of this.preview()) {
            if (!row.exists) {
                continue;
            }
            csvAmounts.set(row.bucket, roundToTwoDecimals(row.amount));
        }

        const buckets: Report['buckets'] = {};
        for (const [key, entry] of Object.entries(report.buckets)) {
            const matchedAmount = csvAmounts.get(key.toLowerCase());
            buckets[key] = {
                ...entry,
                actualSpent: matchedAmount ?? 0,
            };
        }

        this.dataService.updateActiveReport({ buckets });
        this.dataService.saveNow();
        this.update.emit({ buckets });
        this.showModal.set(false);
    }

    closeModal(): void {
        this.showModal.set(false);
    }

    private resolveColumns(headerRow: string): {
        amountIndex: number;
        bucketIndex: number;
        hasHeader: boolean;
    } {
        const headers = parseCsvLine(headerRow).map((h) => h.trim().toLowerCase());

        const amountIndex = headers.findIndex((h) => h === 'amount');
        const bucketIndex = headers.findIndex(
            (h) => h === 'bucket' || h === 'category',
        );

        if (amountIndex >= 0 && bucketIndex >= 0) {
            return { amountIndex, bucketIndex, hasHeader: true };
        }

        if (headers.length >= 4) {
            return { amountIndex: 2, bucketIndex: 3, hasHeader: false };
        }

        return { amountIndex: 0, bucketIndex: 1, hasHeader: false };
    }
}

function parseCsvLine(line: string): string[] {
    const fields: string[] = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < line.length; i++) {
        const char = line[i];

        if (char === '"') {
            if (inQuotes && line[i + 1] === '"') {
                current += '"';
                i++;
            } else {
                inQuotes = !inQuotes;
            }
        } else if (char === ',' && !inQuotes) {
            fields.push(current);
            current = '';
        } else {
            current += char;
        }
    }

    fields.push(current);
    return fields;
}
