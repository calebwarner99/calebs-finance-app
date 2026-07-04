export type FieldType = 'number' | 'boolean' | 'string';

export interface Field {
    key: string;
    label: string;
    type: FieldType;
}

export interface Step {
    id: string;
    component: string;
    title: string;
    allowSkip: boolean;
    fields: Field[];
    next: string | null;
}

export type StepData = Record<string, number | string | boolean>;
export type StepDataMap = Record<string, StepData>;
export type CompletionMap = Record<string, boolean>;
