import { Routes } from '@angular/router';
import { NavigationShellComponent } from './components/navigation-shell/navigation-shell.component';

export const routes: Routes = [
    { path: '', redirectTo: 'workflow', pathMatch: 'full' },
    { path: 'workflow', component: NavigationShellComponent },
];
