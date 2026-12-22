-- Active: 1787061355099@@127.0.0.1@5432@ftp
CREATE DOMAIN payment_status AS text CONSTRAINT chk_payment_status CHECK (
    VALUE IN ('CREATION_PENDING','AUTHORIZED','CAPTURED','CANCELLED','FAILED','UNKNOWN'));

CREATE TABLE payments (
    id uuid PRIMARY KEY,
    status payment_status NOT NULL,
    amount_minor bigint NOT NULL,
    currency char(3) NOT NULL,
    exponent int NOT NULL,
    captured_minor bigint DEFAULT 0 NOT NULL,
    refunded_minor bigint DEFAULT 0 NOT NULL,
    provider text NOT NULL,
    provider_payment_id text UNIQUE,
    failure_code text,
    version int DEFAULT 0 NOT NULL,
    created_at timestamptz DEFAULT NOW() NOT NULL,
    updated_at timestamptz DEFAULT NOW() NOT NULL,

    CONSTRAINT chk_payment_supported_currencies CHECK(currency IN ('USD', 'DOP')),
    CONSTRAINT chk_payment_exponent CHECK(exponent > 0),
    CONSTRAINT chk_payment_amount_minor CHECK(amount_minor >= 0),
    CONSTRAINT chk_payment_captured_minor CHECK(captured_minor >= 0),
    CONSTRAINT chk_payment_refunded_minor CHECK(refunded_minor >= 0),
    CONSTRAINT chk_payment_refunded_minor_lesser_than_captured_minor CHECK(refunded_minor <= captured_minor),
    CONSTRAINT chk_payment_provider CHECK(provider IN ('stripe', 'fake')),
    CONSTRAINT chk_payment_datetimes CHECK(created_at <= updated_at)
);

CREATE INDEX partial_idx_reconciliation_candidates ON payments(updated_at) WHERE status IN ('CREATION_PENDING', 'UNKNOWN');

CREATE TABLE payment_events(
    id bigint GENERATED ALWAYS AS IDENTITY,
    payment_id uuid REFERENCES payments(id) NOT NULL,
    from_status payment_status,
    to_status payment_status NOT NULL,
    reason text NOT NULL,
    source_ref text NOT NULL,
    correlation_id text,
    occurred_at timestamptz NOT NULL,

    CONSTRAINT chk_payment_events_from_status CHECK(from_status IS NOT NULL OR to_status = 'CREATION_PENDING')
);