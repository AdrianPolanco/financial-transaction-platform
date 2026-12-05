import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { getValidationSchemas } from './validation/getValidationSchemas.helper.js';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validationSchema: getValidationSchemas(),
    }),
  ],
  exports: [ConfigModule],
  providers: [],
})
export class ConfigurationModule {}
