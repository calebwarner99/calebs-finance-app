import { Component, Signal, computed, inject, input } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Report } from '../../models/report.model';
import { DataService } from '../../core/data/data.service';

@Component({
    selector: 'app-notes',
    standalone: true,
    imports: [FormsModule],
    template: `
        <section>
            <h2 class="title is-5">Notes</h2>
            <p class="subtitle">Enter notes for this report.</p>
            <textarea
                class="textarea"
                placeholder="Write notes here"
                [ngModel]="notes()"
                (ngModelChange)="onNotesChange($event)"
            ></textarea>
        </section>
    `,
})
export class NotesComponent {
    readonly reportSignal = input.required<Signal<Report | null>>();

    private readonly dataService = inject(DataService);

    readonly notes = computed(() => this.reportSignal()()?.notes ?? '');

    onNotesChange(value: string): void {
        this.dataService.updateActiveReport({ notes: value });
    }
}
