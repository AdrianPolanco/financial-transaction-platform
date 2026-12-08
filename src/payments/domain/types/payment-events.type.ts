import { PaymentStatus } from './payment-status.type.js';

export type PaymentEvent =
  | 'GATEWAY_AUTHORIZED'
  | 'GATEWAY_REJECTED'
  | 'GATEWAY_UNCERTAIN'
  | 'CAPTURE_SUCCEEDED'
  | 'CANCEL_SUCCEEDED';

export type TransitionResultKind = 'APPLIED' | 'NO_OP' | 'INVALID';

export type InvalidTransitionReason = 'CONFLICT' | 'IMPOSSIBLE';

export type TransitionResult =
  | { kind: 'APPLIED'; next: PaymentStatus } // hay transición: el estado cambia
  | { kind: 'NO_OP' } // ya estaba reflejado: no cambia nada
  | { kind: 'INVALID'; reason: InvalidTransitionReason }; // no se puede aplicar: no cambia nada
