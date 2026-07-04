import { Directive, ElementRef, HostListener, inject, output, signal } from '@angular/core';
import { ceilNonNegative, parseNumericInput } from '../utils/finance.utils';

@Directive({
    selector: 'input[appNumericInput]',
    standalone: true,
})
export class NumericInputDirective {
    private readonly el = inject(ElementRef<HTMLInputElement>);

    readonly invalidPaste = signal(false);

    readonly valueChange = output<number>();

    @HostListener('keydown', ['$event'])
    onKeyDown(event: KeyboardEvent): void {
        const allowedKeys = [
            'Backspace',
            'Delete',
            'Tab',
            'Escape',
            'Enter',
            'ArrowLeft',
            'ArrowRight',
            'ArrowUp',
            'ArrowDown',
            'Home',
            'End',
        ];
        if (allowedKeys.includes(event.key)) {
            return;
        }
        if (event.ctrlKey || event.metaKey) {
            return;
        }
        if (/^[0-9.]$/.test(event.key)) {
            return;
        }
        event.preventDefault();
    }

    @HostListener('paste', ['$event'])
    onPaste(event: ClipboardEvent): void {
        const text = event.clipboardData?.getData('text') ?? '';
        if (parseNumericInput(text) === null) {
            event.preventDefault();
            this.invalidPaste.set(true);
            setTimeout(() => this.invalidPaste.set(false), 3000);
        }
    }

    @HostListener('blur')
    onBlur(): void {
        const parsed = parseNumericInput(this.el.nativeElement.value);
        const value = ceilNonNegative(parsed ?? 0);
        this.el.nativeElement.value = String(value);
        this.valueChange.emit(value);
    }
}
