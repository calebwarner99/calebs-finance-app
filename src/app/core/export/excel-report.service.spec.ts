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
        'workflow-completions': { assets: true, notes: false },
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
        return { blob: capturedBlob as Blob, filename: capturedFilename };
    } finally {
        createObjectURL.mockRestore();
        revokeObjectURL.mockRestore();
        createElement.mockRestore();
    }
}

describe('ExcelReportService', () => {
    it('builds a four-sheet workbook with currency, formula, notes, and checkboxes', async () => {
        const { blob } = await generateWorkbook(sampleReport(), sampleSteps());
        const JSZip = (await import('jszip')).default;
        const zip = await JSZip.loadAsync(await blob.arrayBuffer());

        const workbookXml = await zip.file('xl/workbook.xml')?.async('string');
        expect(workbookXml).toContain('name="Net Worth"');
        expect(workbookXml).toContain('name="Budget"');
        expect(workbookXml).toContain('name="Checklist"');
        expect(workbookXml).toContain('name="Notes"');

        const shared = (await zip.file('xl/sharedStrings.xml')?.async('string')) ?? '';
        expect(shared).toContain('Asset Name');
        expect(shared).toContain('Checking');
        expect(shared).toContain('Liabilities');
        expect(shared).toContain('Credit Card');
        expect(shared).toContain('Net Worth');
        expect(shared).toContain('Expense');
        expect(shared).toContain('Food');
        expect(shared).toContain('Checklist');
        expect(shared).toContain('Notes');
        expect(shared).toContain('Line one');
        expect(shared).toContain('Line two');

        const netWorthSheet = await zip.file('xl/worksheets/sheet1.xml')?.async('string');
        expect(netWorthSheet).toContain('SUM(B2:B2)-SUM(B5:B5)');
        expect(netWorthSheet).toContain('1000');
        expect(netWorthSheet).toContain('251');

        const budgetSheet = await zip.file('xl/worksheets/sheet2.xml')?.async('string');
        expect(budgetSheet).toContain('123');

        const styles = await zip.file('xl/styles.xml')?.async('string');
        expect(styles).toContain('$#,##0.00');

        const vml = await zip.file('xl/drawings/vmlDrawing1.vml')?.async('string');
        expect(vml).toContain('ObjectType="Checkbox"');
        expect(vml).toContain('<x:Checked>1</x:Checked>');
        expect(vml).toContain('<x:Checked>0</x:Checked>');
    });
});
