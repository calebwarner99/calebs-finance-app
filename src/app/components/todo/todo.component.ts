import { Component, Signal, inject, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Report } from '../../models/report.model';
import { Step } from '../../models/workflow.model';
import { DataService } from '../../core/data/data.service';

@Component({
    selector: 'app-todo',
    standalone: true,
    imports: [FormsModule],
    templateUrl: './todo.component.html',
})
export class TodoComponent {
    readonly step = input.required<Step>();
    readonly reportSignal = input.required<Signal<Report | null>>();

    readonly complete = output<void>();
    readonly update = output<Partial<Report>>();

    private readonly dataService = inject(DataService);

    isChecked(key: string): boolean {
        return this.reportSignal()()?.checklist[key] ?? false;
    }

    onToggle(key: string, checked: boolean): void {
        const report = this.reportSignal()();
        if (!report) {
            return;
        }
        const checklist = { ...report.checklist, [key]: checked };
        this.dataService.updateActiveReport({ checklist });
        this.update.emit({ checklist });
    }
}
