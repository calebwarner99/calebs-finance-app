import { Report } from '../../models/report.model';

export function ceilNonNegative(value: number): number {
    if (!Number.isFinite(value) || value < 0) {
        return 0;
    }
    return Math.ceil(value);
}

export function parseNumericInput(raw: string): number | null {
    const trimmed = raw.trim();
    if (trimmed === '') {
        return 0;
    }
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed) || parsed < 0) {
        return null;
    }
    return parsed;
}

export function monthCount(startMonth: string, endMonth: string): number {
    const [startYear, startMon] = startMonth.split('-').map(Number);
    const [endYear, endMon] = endMonth.split('-').map(Number);
    return (endYear - startYear) * 12 + (endMon - startMon) + 1;
}

export function sumNumericEntries(entries: Record<string, { value: number }>): number {
    return Object.values(entries).reduce((sum, entry) => sum + (entry.value ?? 0), 0);
}

export function computeNetWorth(report: Report): number {
    return sumNumericEntries(report.accounts) - sumNumericEntries(report.liabilities);
}

export function formatCurrency(amount: number): string {
    return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        maximumFractionDigits: 0,
    }).format(amount);
}

export function formatReportLabel(report: Report): string {
    return `${report.name} (${report.startMonth} – ${report.endMonth})`;
}

export function generateReportName(startMonth: string, endMonth: string): string {
    return `Report ${startMonth} to ${endMonth}`;
}

export function formatBucketDisplay(name: string): string {
    return name
        .split(/\s+/)
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
        .join(' ');
}

export function roundToTwoDecimals(value: number): number {
    return Math.round(value * 100) / 100;
}
