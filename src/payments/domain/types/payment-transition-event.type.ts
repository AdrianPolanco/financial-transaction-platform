import {
  InvalidTransitionReason,
  TransitionResultKind,
} from './payment-events.type.js';
import { PaymentId } from './payment-id.type.js';
import { PaymentStatus } from './payment-status.type.js';

export type PaymentTransitionEvent = {
  paymentId: PaymentId;
  previous: PaymentStatus;
  next?: PaymentStatus;
  result: TransitionResultKind;
  reason?: InvalidTransitionReason;
  tried_at: Date;
};
