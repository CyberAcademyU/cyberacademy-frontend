import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { App } from './app/app';
import { markNativePlatform } from './app/core/platform';

markNativePlatform();

bootstrapApplication(App, appConfig)
  .catch((err) => console.error(err));
