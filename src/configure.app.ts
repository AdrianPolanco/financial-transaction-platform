import { INestApplication, VersioningType } from '@nestjs/common';

export const API_PREFIX = 'api';
export const DEFAULT_API_VERSION = '1';

export function configureApp(app: INestApplication) {
  app.setGlobalPrefix(API_PREFIX, { exclude: [] });
  app.enableVersioning({
    type: VersioningType.URI,
    defaultVersion: DEFAULT_API_VERSION,
  });
  app.enableShutdownHooks();
}
