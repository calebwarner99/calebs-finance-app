import { Injectable } from '@angular/core';
import type JSZip from 'jszip';
import type { WorkBook, WorkSheet } from 'xlsx';
import { Report } from '../../models/report.model';
import { Step } from '../../models/workflow.model';

type SheetJs = typeof import('xlsx');

const USD_FORMAT = '$#,##0.00';
const NOTES_COLUMN_WIDTH = 120;
const CHECKLIST_SHEET_NAME = 'Checklist';
const NOTES_SHEET_NAME = 'Notes';

interface HeaderTargets {
    boldCells: string[];
    boldCurrencyCells: string[];
    wrapCells: string[];
}

interface SheetHeaderPlan {
    sheetName: string;
    targets: HeaderTargets;
}

interface CheckboxSpec {
    row: number;
    checked: boolean;
}

@Injectable({ providedIn: 'root' })
export class ExcelReportService {
    generateReportExcel(report: Report, steps: Step[]): void {
        void this.createAndDownload(report, steps).catch((err) => {
            console.error(err);
        });
    }

    private async createAndDownload(report: Report, steps: Step[]): Promise<void> {
        const xlsx = await import('xlsx');
        const { workbook, sheetPlans, checkboxes } = this.buildWorkbook(xlsx, report, steps);
        const filename = this.buildFilename(new Date());
        await this.writeAndDownload(xlsx, workbook, filename, sheetPlans, checkboxes);
    }

    private buildWorkbook(
        xlsx: SheetJs,
        report: Report,
        steps: Step[],
    ): {
        workbook: WorkBook;
        sheetPlans: SheetHeaderPlan[];
        checkboxes: CheckboxSpec[];
    } {
        const netWorth = this.buildNetWorthSheet(xlsx, report);
        const budget = this.buildBudgetSheet(xlsx, report);
        const checklist = this.buildChecklistSheet(xlsx, report, steps);
        const notes = this.buildNotesSheet(xlsx, report);

        const workbook = xlsx.utils.book_new();
        xlsx.utils.book_append_sheet(workbook, netWorth.sheet, 'Net Worth');
        xlsx.utils.book_append_sheet(workbook, budget.sheet, 'Budget');
        xlsx.utils.book_append_sheet(workbook, checklist.sheet, CHECKLIST_SHEET_NAME);
        xlsx.utils.book_append_sheet(workbook, notes.sheet, NOTES_SHEET_NAME);

        return {
            workbook,
            sheetPlans: [
                { sheetName: 'Net Worth', targets: netWorth.targets },
                { sheetName: 'Budget', targets: budget.targets },
                { sheetName: CHECKLIST_SHEET_NAME, targets: checklist.targets },
                { sheetName: NOTES_SHEET_NAME, targets: notes.targets },
            ],
            checkboxes: checklist.checkboxes,
        };
    }

    private buildNetWorthSheet(
        xlsx: SheetJs,
        report: Report,
    ): { sheet: WorkSheet; targets: HeaderTargets } {
        const accounts = Object.values(report.accounts ?? {});
        const liabilities = Object.values(report.liabilities ?? {});

        const rows: (string | number)[][] = [];
        rows.push(['Asset Name', 'Amount']);
        for (const entry of accounts) {
            rows.push([entry.label, this.roundedCurrency(entry.value)]);
        }

        const assetsLastRow = 1 + accounts.length;
        rows.push([]);
        rows.push(['Liabilities', 'Amount']);
        const liabilitiesHeaderRow = assetsLastRow + 2;
        for (const entry of liabilities) {
            rows.push([entry.label, this.roundedCurrency(entry.value)]);
        }
        const liabilitiesLastRow = liabilitiesHeaderRow + liabilities.length;
        rows.push([]);
        rows.push(['Net Worth', 0]);
        const netWorthRow = liabilitiesLastRow + 2;

        const sheet = xlsx.utils.aoa_to_sheet(rows);
        this.applyCurrencyFormat(sheet, 2, assetsLastRow);
        this.applyCurrencyFormat(sheet, liabilitiesHeaderRow + 1, liabilitiesLastRow);

        const assetsSum = accounts.length > 0 ? `SUM(B2:B${assetsLastRow})` : '0';
        const liabilitiesSum =
            liabilities.length > 0
                ? `SUM(B${liabilitiesHeaderRow + 1}:B${liabilitiesLastRow})`
                : '0';
        sheet[`B${netWorthRow}`] = {
            t: 'n',
            f: `${assetsSum}-${liabilitiesSum}`,
            z: USD_FORMAT,
        };

        return {
            sheet,
            targets: {
                boldCells: [
                    'A1',
                    'B1',
                    `A${liabilitiesHeaderRow}`,
                    `B${liabilitiesHeaderRow}`,
                    `A${netWorthRow}`,
                ],
                boldCurrencyCells: [`B${netWorthRow}`],
                wrapCells: [],
            },
        };
    }

    private buildBudgetSheet(
        xlsx: SheetJs,
        report: Report,
    ): { sheet: WorkSheet; targets: HeaderTargets } {
        const buckets = Object.values(report.buckets ?? {});
        const rows: (string | number)[][] = [['Expense', 'Amount']];
        for (const bucket of buckets) {
            rows.push([bucket.label, this.roundedCurrency(bucket.actualSpent)]);
        }
        const sheet = xlsx.utils.aoa_to_sheet(rows);
        this.applyCurrencyFormat(sheet, 2, 1 + buckets.length);
        return {
            sheet,
            targets: {
                boldCells: ['A1', 'B1'],
                boldCurrencyCells: [],
                wrapCells: [],
            },
        };
    }

    private buildChecklistSheet(
        xlsx: SheetJs,
        report: Report,
        steps: Step[],
    ): { sheet: WorkSheet; targets: HeaderTargets; checkboxes: CheckboxSpec[] } {
        const completions = report['workflow-completions'] ?? {};
        const rows: string[][] = [['Checklist', '']];
        const checkboxes: CheckboxSpec[] = [];

        for (const [index, step] of steps.entries()) {
            const row = index + 2;
            rows.push(['', step.title]);
            checkboxes.push({
                row,
                checked: completions[step.id] === true,
            });
        }

        const sheet = xlsx.utils.aoa_to_sheet(rows);
        sheet['!merges'] = [{ s: { r: 0, c: 0 }, e: { r: 0, c: 1 } }];
        sheet['!cols'] = [{ wch: 6 }, { wch: 40 }];

        return {
            sheet,
            targets: {
                boldCells: ['A1', 'B1'],
                boldCurrencyCells: [],
                wrapCells: [],
            },
            checkboxes,
        };
    }

    private buildNotesSheet(
        xlsx: SheetJs,
        report: Report,
    ): { sheet: WorkSheet; targets: HeaderTargets } {
        const noteLines = this.aggregateNoteLines(report);
        const rows: string[][] = [['Notes'], ...noteLines.map((line) => [line])];
        const sheet = xlsx.utils.aoa_to_sheet(rows);
        sheet['!cols'] = [{ wch: NOTES_COLUMN_WIDTH }];

        const wrapCells = noteLines.map((_, index) => `A${index + 2}`);
        wrapCells.push('A1');

        return {
            sheet,
            targets: {
                boldCells: ['A1'],
                boldCurrencyCells: [],
                wrapCells,
            },
        };
    }

    private aggregateNoteLines(report: Report): string[] {
        const sources = [report.notes ?? ''];
        return sources.flatMap((text) => text.split('\n'));
    }

    private applyCurrencyFormat(sheet: WorkSheet, startRow: number, endRow: number): void {
        if (endRow < startRow) {
            return;
        }
        for (let row = startRow; row <= endRow; row++) {
            const cell = sheet[`B${row}`];
            if (cell && cell.t === 'n') {
                cell.z = USD_FORMAT;
            }
        }
    }

    private roundedCurrency(value: number): number {
        return Math.round(Number.isFinite(value) ? value : 0);
    }

    private buildFilename(now: Date): string {
        const year = now.getFullYear();
        const month = String(now.getMonth() + 1).padStart(2, '0');
        const day = String(now.getDate()).padStart(2, '0');
        return `${year}-${month}-${day} Finances.xlsx`;
    }

    private async writeAndDownload(
        xlsx: SheetJs,
        workbook: WorkBook,
        filename: string,
        sheetPlans: SheetHeaderPlan[],
        checkboxes: CheckboxSpec[],
    ): Promise<void> {
        const raw = xlsx.write(workbook, {
            bookType: 'xlsx',
            type: 'array',
            cellStyles: true,
        }) as ArrayBuffer;
        const zip = await this.loadZip(raw);
        await this.enhanceWorkbook(zip, sheetPlans, checkboxes);
        const blob = await zip.generateAsync({
            type: 'blob',
            mimeType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        });
        this.triggerDownload(blob, filename);
    }

    private async loadZip(raw: ArrayBuffer): Promise<JSZip> {
        const mod = (await import('jszip')) as unknown as {
            loadAsync?: (data: ArrayBuffer) => Promise<JSZip>;
            default?: { loadAsync: (data: ArrayBuffer) => Promise<JSZip> };
        };
        const api = mod.loadAsync ? mod : mod.default;
        if (!api?.loadAsync) {
            throw new Error('JSZip loadAsync is unavailable');
        }
        return api.loadAsync(raw);
    }

    private async enhanceWorkbook(
        zip: JSZip,
        sheetPlans: SheetHeaderPlan[],
        checkboxes: CheckboxSpec[],
    ): Promise<void> {
        const stylesPath = 'xl/styles.xml';
        const stylesFile = zip.file(stylesPath);
        if (!stylesFile) {
            return;
        }

        const styleIds = this.extendStyles(await stylesFile.async('string'));
        zip.file(stylesPath, styleIds.xml);

        const sheetFiles = await this.mapSheetNamesToPaths(zip);
        for (const plan of sheetPlans) {
            const path = sheetFiles.get(plan.sheetName);
            if (!path) {
                continue;
            }
            const file = zip.file(path);
            if (!file) {
                continue;
            }
            let xml = await file.async('string');
            for (const cell of plan.targets.boldCells) {
                xml = this.setCellStyle(xml, cell, styleIds.bold);
            }
            for (const cell of plan.targets.boldCurrencyCells) {
                xml = this.setCellStyle(xml, cell, styleIds.boldCurrency);
            }
            for (const cell of plan.targets.wrapCells) {
                xml = this.setCellStyle(
                    xml,
                    cell,
                    cell === 'A1' ? styleIds.boldWrap : styleIds.wrap,
                );
            }
            if (plan.sheetName === NOTES_SHEET_NAME) {
                xml = this.applyColumnWrapStyle(xml, styleIds.wrap);
            }
            zip.file(path, xml);
        }

        const checklistPath = sheetFiles.get(CHECKLIST_SHEET_NAME);
        if (checklistPath && checkboxes.length > 0) {
            await this.addChecklistCheckboxes(zip, checklistPath, checkboxes);
        }
    }

    private extendStyles(stylesXml: string): {
        xml: string;
        bold: number;
        boldCurrency: number;
        wrap: number;
        boldWrap: number;
    } {
        let xml = stylesXml;
        const fontsMatch = xml.match(/<fonts count="(\d+)">([\s\S]*?)<\/fonts>/);
        const fontId = fontsMatch ? Number(fontsMatch[1]) : 1;
        const boldFont =
            '<font><b/><sz val="11"/><color theme="1"/><name val="Calibri"/><family val="2"/></font>';
        if (fontsMatch) {
            xml = xml.replace(
                fontsMatch[0],
                `<fonts count="${fontId + 1}">${fontsMatch[2]}${boldFont}</fonts>`,
            );
        }

        const currencyFmt = this.findCurrencyNumFmtId(xml);
        const xfsMatch = xml.match(/<cellXfs count="(\d+)">([\s\S]*?)<\/cellXfs>/);
        const xfCount = xfsMatch ? Number(xfsMatch[1]) : 1;
        const boldXf = `<xf numFmtId="0" fontId="${fontId}" fillId="0" borderId="0" xfId="0" applyFont="1"/>`;
        const boldCurrencyXf = `<xf numFmtId="${currencyFmt}" fontId="${fontId}" fillId="0" borderId="0" xfId="0" applyFont="1" applyNumberFormat="1"/>`;
        const wrapXf =
            '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment wrapText="1"/></xf>';
        const boldWrapXf = `<xf numFmtId="0" fontId="${fontId}" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment wrapText="1"/></xf>`;
        if (xfsMatch) {
            xml = xml.replace(
                xfsMatch[0],
                `<cellXfs count="${xfCount + 4}">${xfsMatch[2]}${boldXf}${boldCurrencyXf}${wrapXf}${boldWrapXf}</cellXfs>`,
            );
        }

        return {
            xml,
            bold: xfCount,
            boldCurrency: xfCount + 1,
            wrap: xfCount + 2,
            boldWrap: xfCount + 3,
        };
    }

    private findCurrencyNumFmtId(stylesXml: string): number {
        const match = stylesXml.match(/<numFmt numFmtId="(\d+)" formatCode="\$#,##0\.00"\/>/);
        if (match) {
            return Number(match[1]);
        }
        return 164;
    }

    private setCellStyle(sheetXml: string, cellRef: string, styleId: number): string {
        const re = new RegExp(`(<c\\b[^>]*\\br="${cellRef}"[^>]*)(/?>)`);
        return sheetXml.replace(re, (_full, start: string, end: string) => {
            if (/\bs="\d+"/.test(start)) {
                return `${start.replace(/\bs="\d+"/, `s="${styleId}"`)}${end}`;
            }
            return `${start} s="${styleId}"${end}`;
        });
    }

    private applyColumnWrapStyle(sheetXml: string, styleId: number): string {
        return sheetXml.replace(/<col\b([^>]*)\/?>/, (full, attrs: string) => {
            if (/\bmin="1"/.test(attrs) || /\bmin="1"/.test(full)) {
                if (/\bstyle="\d+"/.test(full)) {
                    return full.replace(/\bstyle="\d+"/, `style="${styleId}"`);
                }
                return `<col${attrs} style="${styleId}"/>`;
            }
            return full;
        });
    }

    private async mapSheetNamesToPaths(zip: JSZip): Promise<Map<string, string>> {
        const result = new Map<string, string>();
        const workbookXml = await zip.file('xl/workbook.xml')?.async('string');
        const relsXml = await zip.file('xl/_rels/workbook.xml.rels')?.async('string');
        if (!workbookXml || !relsXml) {
            return result;
        }

        const relTargets = new Map<string, string>();
        const relRe =
            /<Relationship\b[^>]*Id="([^"]+)"[^>]*Target="([^"]+)"[^>]*\/>|<Relationship\b[^>]*Target="([^"]+)"[^>]*Id="([^"]+)"[^>]*\/>/g;
        let relMatch: RegExpExecArray | null;
        while ((relMatch = relRe.exec(relsXml)) !== null) {
            const id = relMatch[1] ?? relMatch[4];
            const target = relMatch[2] ?? relMatch[3];
            relTargets.set(id, target.replace(/^\//, ''));
        }

        const sheetRe = /<sheet\b[^>]*name="([^"]+)"[^>]*r:id="([^"]+)"[^>]*\/>/g;
        let sheetMatch: RegExpExecArray | null;
        while ((sheetMatch = sheetRe.exec(workbookXml)) !== null) {
            const target = relTargets.get(sheetMatch[2]);
            if (!target) {
                continue;
            }
            const path = target.startsWith('xl/') ? target : `xl/${target.replace(/^\.\//, '')}`;
            result.set(sheetMatch[1], path);
        }
        return result;
    }

    private async addChecklistCheckboxes(
        zip: JSZip,
        checklistPath: string,
        checkboxes: CheckboxSpec[],
    ): Promise<void> {
        const sheetFile = zip.file(checklistPath);
        if (!sheetFile) {
            return;
        }
        let sheetXml = await sheetFile.async('string');
        if (!sheetXml.includes('<legacyDrawing')) {
            sheetXml = sheetXml.replace('</worksheet>', '<legacyDrawing r:id="rId1"/></worksheet>');
        }
        zip.file(checklistPath, sheetXml);

        const relsPath = this.worksheetRelsPath(checklistPath);
        zip.file(
            relsPath,
            `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/vmlDrawing" Target="../drawings/vmlDrawing1.vml"/>
</Relationships>`,
        );
        zip.file('xl/drawings/vmlDrawing1.vml', this.buildCheckboxVml(checkboxes));

        const contentTypesPath = '[Content_Types].xml';
        const contentTypesFile = zip.file(contentTypesPath);
        if (contentTypesFile) {
            let contentTypes = await contentTypesFile.async('string');
            if (!contentTypes.includes('Extension="vml"')) {
                contentTypes = contentTypes.replace(
                    '</Types>',
                    '<Default Extension="vml" ContentType="application/vnd.openxmlformats-officedocument.vmlDrawing"/></Types>',
                );
            }
            zip.file(contentTypesPath, contentTypes);
        }
    }

    private worksheetRelsPath(sheetPath: string): string {
        const fileName = sheetPath.split('/').pop() ?? 'sheet3.xml';
        return `xl/worksheets/_rels/${fileName}.rels`;
    }

    private buildCheckboxVml(checkboxes: CheckboxSpec[]): string {
        const shapes = checkboxes
            .map((item, index) => {
                const shapeId = 1025 + index;
                const row0 = item.row - 1;
                const checked = item.checked ? '1' : '0';
                return `<v:shape id="_x0000_s${shapeId}" type="#_x0000_t201" style="position:absolute;margin-left:4.5pt;margin-top:4.5pt;width:12pt;height:12pt;z-index:1" filled="t" fillcolor="window [65]" stroked="t" strokecolor="windowText [64]" o:insetmode="auto">
  <v:fill color2="window [65]"/>
  <x:ClientData ObjectType="Checkbox">
   <x:Anchor>0, 3, ${row0}, 3, 0, 15, ${item.row}, 15</x:Anchor>
   <x:AutoFill>False</x:AutoFill>
   <x:AutoLine>False</x:AutoLine>
   <x:Checked>${checked}</x:Checked>
   <x:NoThreeD/>
  </x:ClientData>
 </v:shape>`;
            })
            .join('\n ');

        return `<xml xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel">
 <o:shapelayout v:ext="edit">
  <o:idmap v:ext="edit" data="1"/>
 </o:shapelayout>
 <v:shapetype id="_x0000_t201" coordsize="21600,21600" o:spt="201" path="m,l,21600r21600,l21600,xe">
  <v:stroke joinstyle="miter"/>
  <v:path shadowok="f" o:extrusionok="f" strokeok="f" fillok="f" o:connecttype="rect"/>
  <o:lock v:ext="edit" shapetype="t"/>
 </v:shapetype>
 ${shapes}
</xml>`;
    }

    private triggerDownload(blob: Blob, filename: string): void {
        const url = URL.createObjectURL(blob);
        const anchor = document.createElement('a');
        anchor.href = url;
        anchor.download = filename;
        document.body.appendChild(anchor);
        anchor.click();
        document.body.removeChild(anchor);
        URL.revokeObjectURL(url);
    }
}
