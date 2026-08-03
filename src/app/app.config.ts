import { ApplicationConfig, inject, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core';
import { provideHttpClient } from '@angular/common/http';
import { provideRouter } from '@angular/router';

import { routes } from './app.routes';
import { DataService } from './core/data/data.service';
import { WorkflowService } from './core/workflow/workflow.service';

export const appConfig: ApplicationConfig = {
    providers: [
        provideBrowserGlobalErrorListeners(),
        provideRouter(routes),
        provideHttpClient(),
        provideAppInitializer(() => {
            const dataService = inject(DataService);
            const workflowService = inject(WorkflowService);
            return (async () => {
                await workflowService.loadWorkflow();
                await dataService.loadSeedData();
            })();
        }),
    ],
};
