CREATE OR REPLACE FUNCTION fn_invalid_new_payment_status() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'New payments are expected to be in CREATION_PENDING status, the actual value was: %', NEW.status
        USING ERRCODE = 'DOM01';
END;
$$;

CREATE OR REPLACE FUNCTION check_payment_status_transition() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
BEGIN
    /*IF 
        (OLD.status = 'CREATION_PENDING' AND NEW.status NOT IN ('AUTHORIZED', 'FAILED', 'UNKNOWN'))
        OR (OLD.status = 'UNKNOWN' AND NEW.status NOT IN ('AUTHORIZED', 'FAILED'))    
        OR (OLD.status = 'AUTHORIZED' AND NEW.status NOT IN ('CAPTURED', 'CANCELLED'))
        OR (OLD.status IN ('CAPTURED', 'CANCELLED', 'FAILED'))
    THEN
        RAISE EXCEPTION 'Invalid transition of payment status: % -> %', OLD.status, NEW.status
            USING ERRCODE = 'DOM02';
    END IF;*/

    IF NOT ((OLD.status, NEW.status) IN (
        ('CREATION_PENDING', 'AUTHORIZED'),
        ('CREATION_PENDING', 'FAILED'),
        ('CREATION_PENDING', 'UNKNOWN'),
        ('UNKNOWN', 'AUTHORIZED'),
        ('UNKNOWN', 'FAILED'),
        ('AUTHORIZED', 'CAPTURED'),
        ('AUTHORIZED', 'CANCELLED')
    )) THEN
        RAISE EXCEPTION 'Invalid transition of payment status: % -> %', OLD.status, NEW.status
            USING ERRCODE = 'DOM02';
    END IF;

    RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION fn_reject_modification() RETURNS TRIGGER
LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION '% is append-only', TG_TABLE_NAME USING ERRCODE = 'DOM03';
END;
$$;

CREATE TRIGGER trg_new_payments_status BEFORE INSERT ON payments FOR EACH ROW 
WHEN (NEW.status IS DISTINCT FROM 'CREATION_PENDING')
EXECUTE FUNCTION fn_invalid_new_payment_status();

CREATE TRIGGER trg_invalid_transitions BEFORE UPDATE OF status ON payments FOR EACH ROW
WHEN (OLD.status IS DISTINCT FROM NEW.status)
EXECUTE FUNCTION check_payment_status_transition();

CREATE TRIGGER trg_payment_events_no_delete BEFORE DELETE OR UPDATE ON payment_events
FOR EACH ROW EXECUTE FUNCTION fn_reject_modification();

CREATE TRIGGER trg_payment_events_no_truncate BEFORE TRUNCATE ON payment_events
FOR EACH STATEMENT EXECUTE FUNCTION fn_reject_modification();