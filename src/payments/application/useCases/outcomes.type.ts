import { ProviderOutcome } from '../../../configuration/validation/schemas/index.js';

export type PaymentUseCaseOutcome = ProviderOutcome | 'VALIDATION_ERROR';
