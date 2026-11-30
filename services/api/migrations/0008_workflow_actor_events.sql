-- Up Migration
-- Panel aksiyonlarını vatandaş zaman çizelgesine doğru aktör ve notla yaz.
--
-- 0007'deki tetikleyici her durum değişimini `actor_type='system'` ve notsuz
-- yazıyordu. Personel bir ihbarı "Ekibe atandı" veya "Çözüldü" yaptığında
-- vatandaş ekranında "Sistem" ve açıklamasız görünüyordu. Bu migration
-- tetikleyiciyi transaction-yerel ayarları okuyacak şekilde günceller:
--
--   SET LOCAL yaya.actor_type = 'staff';
--   SET LOCAL yaya.actor_id   = '<uuid>';
--   SET LOCAL yaya.public_note = '...';
--
-- `SET LOCAL` yalnızca o transaction'da geçerlidir; bağlantı havuzunda
-- sızıntı olmaz. Ayar verilmezse eski davranış (sistem) korunur.

CREATE OR REPLACE FUNCTION record_report_status_change()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
    v_actor_type text := 'system';
    v_actor_id   uuid := NULL;
    v_note       text := NULL;
BEGIN
    IF OLD.workflow_status IS NOT DISTINCT FROM NEW.workflow_status THEN
        RETURN NEW;
    END IF;

    BEGIN
        v_actor_type := coalesce(
            nullif(current_setting('yaya.actor_type', true), ''),
            'system'
        );
        v_actor_id := nullif(current_setting('yaya.actor_id', true), '')::uuid;
        v_note := nullif(current_setting('yaya.public_note', true), '');
    EXCEPTION WHEN others THEN
        -- Bozuk ayar değeri ihbar güncellemesini engellemesin.
        v_actor_type := 'system';
        v_actor_id := NULL;
        v_note := NULL;
    END;

    IF v_actor_type NOT IN ('citizen', 'staff', 'field_team', 'system') THEN
        v_actor_type := 'system';
    END IF;

    INSERT INTO report_events (
        report_id, event_type, from_status, to_status, actor_type, actor_id,
        public_note, visible_to_citizen, created_at
    ) VALUES (
        NEW.id, 'status_changed', OLD.workflow_status, NEW.workflow_status,
        v_actor_type, v_actor_id, v_note, true, now()
    );

    RETURN NEW;
END;
$$;

COMMENT ON FUNCTION record_report_status_change() IS
    'Durum değişimini vatandaş zaman çizelgesine yazar; aktör ve not SET LOCAL ile verilir.';

-- Takip kodu araması büyük/küçük harf ve tire olmadan da çalışsın.
CREATE INDEX IF NOT EXISTS idx_reports_tracking_code_normalized
    ON reports (upper(replace(tracking_code, '-', '')));

-- Down Migration
DROP INDEX IF EXISTS idx_reports_tracking_code_normalized;

CREATE OR REPLACE FUNCTION record_report_status_change()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    IF OLD.workflow_status IS DISTINCT FROM NEW.workflow_status THEN
        INSERT INTO report_events (
            report_id, event_type, from_status, to_status, actor_type,
            public_note, visible_to_citizen, created_at
        ) VALUES (
            NEW.id, 'status_changed', OLD.workflow_status, NEW.workflow_status,
            'system', NULL, true, now()
        );
    END IF;
    RETURN NEW;
END;
$$;
