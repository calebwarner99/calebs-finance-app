import { ExcelReportService } from './excel-report.service';
import { Report } from '../../models/report.model';
import { Step } from '../../models/workflow.model';

function sampleReport(): Report {
    return {
        reportId: '1',
        name: 'Test',
        startMonth: '2026-01',
        endMonth: '2026-01',
        createdAt: '',
        modifiedAt: '',
        accounts: {
            checking: { value: 1000.4, label: 'Checking', type: 'number' },
        },
        liabilities: {
            cc: { value: 250.6, label: 'Credit Card', type: 'number' },
        },
        buckets: {
            food: { budgetTarget: 400, actualSpent: 123.4, label: 'Food', type: 'number' },
        },
        'workflow-completions': {
            assets: true,
            notes: false,
            bankStatements: true,
            creditCard: false,
            extraItem: true,
        },
        notes: 'Line one\nLine two',
    };
}

function sampleSteps(): Step[] {
    return [
        {
            id: 'assets',
            component: 'AssetsComponent',
            title: 'Assets',
            allowSkip: false,
            fields: [],
            next: 'todo',
        },
        {
            id: 'todo',
            component: 'TodoComponent',
            title: 'Checklist',
            allowSkip: true,
            fields: [
                { key: 'bankStatements', label: 'Include bank statements', type: 'boolean' },
                { key: 'creditCard', label: 'Include credit card purchases', type: 'boolean' },
            ],
            next: 'todoExtra',
        },
        {
            id: 'todoExtra',
            component: 'TodoComponent',
            title: 'Follow-up',
            allowSkip: true,
            fields: [{ key: 'extraItem', label: 'Review extra item', type: 'boolean' }],
            next: 'notes',
        },
        {
            id: 'notes',
            component: 'NotesComponent',
            title: 'Notes',
            allowSkip: true,
            fields: [],
            next: null,
        },
    ];
}

async function generateWorkbook(
    report: Report,
    steps: Step[],
): Promise<{ blob: Blob; filename: string }> {
    let capturedBlob: Blob | null = null;
    let capturedFilename = '';

    const createObjectURL = vi.spyOn(URL, 'createObjectURL').mockImplementation((obj) => {
        capturedBlob = obj as Blob;
        return 'blob:mock';
    });
    const revokeObjectURL = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => undefined);
    const origCreate = document.createElement.bind(document);
    const createElement = vi.spyOn(document, 'createElement').mockImplementation((tagName, options) => {
        const el = origCreate(tagName, options);
        if (String(tagName).toLowerCase() === 'a') {
            el.click = () => {
                capturedFilename = (el as HTMLAnchorElement).download;
            };
        }
        return el;
    });

    try {
        new ExcelReportService().generateReportExcel(report, steps);
        await vi.waitFor(() => {
            expect(capturedBlob).toBeTruthy();
            expect(capturedFilename).toMatch(/^\d{4}-\d{2}-\d{2} Finances\.xlsx$/);
        });
        return { blob: capturedBlob as unknown as Blob, filename: capturedFilename };
    } finally {
        createObjectURL.mockRestore();
        revokeObjectURL.mockRestore();
        createElement.mockRestore();
    }
}

describe('ExcelReportService', () => {
    it('builds a four-sheet workbook with currency, formula, notes, and Yes/No checklist', async () => {
        const { blob } = await generateWorkbook(sampleReport(), sampleSteps());
        const JSZip = (await import('jszip')).default;
        const zip = await JSZip.loadAsync(await blob.arrayBuffer());

        const workbookXml = await zip.file('xl/workbook.xml')?.async('string');
        expect(workbookXml).toContain('name="Net Worth"');
        expect(workbookXml).toContain('name="Budget"');
        expect(workbookXml).toContain('name="Checklist"');
        expect(workbookXml).toContain('name="Notes"');

        const netWorthXml = (await zip.file('xl/worksheets/sheet1.xml')?.async('string')) ?? '';
        const budgetXml = (await zip.file('xl/worksheets/sheet2.xml')?.async('string')) ?? '';
        const checklistXml = (await zip.file('xl/worksheets/sheet3.xml')?.async('string')) ?? '';
        const notesXml = (await zip.file('xl/worksheets/sheet4.xml')?.async('string')) ?? '';

        expect(netWorthXml).toContain('Asset Name');
        expect(netWorthXml).toContain('Checking');
        expect(netWorthXml).toContain('Liabilities');
        expect(netWorthXml).toContain('Credit Card');
        expect(netWorthXml).toContain('Net Worth');
        expect(netWorthXml).toMatch(/<col\b[^>]*\bwidth="32"/);
        expect(netWorthXml).toMatch(/<col\b[^>]*\bwidth="14"/);
        expect(budgetXml).toContain('Expense');
        expect(budgetXml).toContain('Food');
        expect(budgetXml).toMatch(/<col\b[^>]*\bwidth="32"/);
        expect(budgetXml).toMatch(/<col\b[^>]*\bwidth="14"/);
        expect(checklistXml).toContain('Complete');
        expect(checklistXml).toContain('Step');
        expect(checklistXml).toContain('Yes');
        expect(checklistXml).toContain('No');
        expect(checklistXml).toContain('Include bank statements');
        expect(checklistXml).toContain('Include credit card purchases');
        expect(checklistXml).toContain('Review extra item');
        expect(checklistXml).not.toContain('Assets');
        expect(checklistXml).not.toContain('Follow-up');
        expect(checklistXml).not.toContain('Notes');
        expect(notesXml).toContain('Notes');
        expect(notesXml).toContain('Line one');
        expect(notesXml).toContain('Line two');
        expect(notesXml).toMatch(/<col\b[^>]*\bstyle="\d+"\s*\/>/);
        expect(notesXml).not.toMatch(/\/\s+style="/);

        expect(netWorthXml).toContain('SUM(B2:B2)-SUM(B5:B5)');
        expect(netWorthXml).toContain('1000');
        expect(netWorthXml).toContain('251');
        expect(budgetXml).toContain('123');

        const styles = await zip.file('xl/styles.xml')?.async('string');
        expect(styles).toContain('$#,##0.00');

        expect(checklistXml).not.toContain('legacyDrawing');
        expect(zip.file('xl/drawings/vmlDrawing1.vml')).toBeNull();
        expect(netWorthXml).not.toContain('ignoredErrors');
        expect(Object.values(zip.files).some((entry) => entry.dir)).toBe(false);
    });
});
