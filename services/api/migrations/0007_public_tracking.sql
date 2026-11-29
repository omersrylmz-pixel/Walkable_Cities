-- Up Migration
-- Sprint 1: vatandaş takip kodu, operasyon durumu ve kamuya açık harita.
--
-- `report_status` AI inceleme durumudur; sahadaki çözümü anlatmaz. Bu migration
-- ikinci bir durum katmanı (`workflow_status`) ve vatandaşın hesapsız takip
-- edebilmesi için çakışmasız `tracking_code` ekler.

DO $$ BEGIN
    CREATE TYPE workflow_status AS ENUM (
        'received',     -- ihbar bize ulaştı
        'under_review', -- ekip bilgileri inceliyor
        'assigned',     -- birim/ekip görevlendirildi
        'in_progress',  -- saha ekibi iş üzerinde
        'resolved',     -- çözüm notu ve fotoğrafıyla kapatıldı
        'closed',       -- çözülemedi / kapsam dışı
        'duplicate'     -- başka ihbarla birleştirildi
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

ALTER TABLE reports
    ADD COLUMN IF NOT EXISTS tracking_code      text,
    ADD COLUMN IF NOT EXISTS workflow_status    workflow_status NOT NULL DEFAULT 'received',
    ADD COLUMN IF NOT EXISTS public_area_label  text,
    ADD COLUMN IF NOT EXISTS assigned_unit      text,
    ADD COLUMN IF NOT EXISTS sla_due_at         timestamptz,
    ADD COLUMN IF NOT EXISTS resolved_at        timestamptz,
    ADD COLUMN IF NOT EXISTS public_visibility  boolean NOT NULL DEFAULT true,
    ADD COLUMN IF NOT EXISTS source             text NOT NULL DEFAULT 'mobile';

-- Kaynak yalnızca bilinen değerleri alsın. Mevcut satırlar olduğu için
-- kısıt önce doğrulanmadan eklenir, sonra doğrulanır.
DO $$ BEGIN
    ALTER TABLE reports
        ADD CONSTRAINT reports_source_check
        CHECK (source IN ('mobile', 'web', 'import')) NOT VALID;
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
ALTER TABLE reports VALIDATE CONSTRAINT reports_source_check;

COMMENT ON COLUMN reports.tracking_code IS
    'Vatandaşın hesapsız takip kodu (YY-XXXXXX, Crockford Base32).';
COMMENT ON COLUMN reports.workflow_status IS
    'Sahadaki operasyon durumu; AI inceleme durumundan (status) bağımsızdır.';
COMMENT ON COLUMN reports.public_visibility IS
    'Kamuya açık uygulama içi haritada gösterilsin mi?';
COMMENT ON COLUMN reports.public_area_label IS
    'Kamuya açık yaklaşık bölge etiketi; tam adres yerine kullanılır.';

-- ---------------------------------------------------------------------------
-- Takip kodu üretimi
-- ---------------------------------------------------------------------------
-- Crockford Base32: karışan 0/O ve 1/I/L yok. 6 karakter ≈ 30 bit; tahmin
-- edilebilir sıralı kod üretilmez. Fonksiyon çakışmada yeniden dener.
CREATE OR REPLACE FUNCTION generate_tracking_code()
RETURNS text
LANGUAGE plpgsql
VOLATILE
AS $$
DECLARE
    candidate text;
BEGIN
    LOOP
        SELECT 'YY-' || string_agg(
                   substr('0123456789ABCDEFGHJKMNPQRSTVWXYZ',
                          (floor(random() * 32))::int + 1, 1),
                   '' ORDER BY n)
          INTO candidate
          FROM generate_series(1, 6) AS s(n);

        EXIT WHEN NOT EXISTS (
            SELECT 1 FROM reports WHERE tracking_code = candidate
        );
    END LOOP;

    RETURN candidate;
END;
$$;

COMMENT ON FUNCTION generate_tracking_code() IS
    'Çakışmasız, tahmin edilemez 6 karakterlik vatandaş takip kodu üretir.';

-- Mevcut kayıtları geriye dönük kodla. Uygulama yeni kayıtlarda kodu
-- kendisi üretir; bu varsayılan yalnızca tohumlama/doğrudan SQL içindir.
DO $$
DECLARE
    report_row record;
    code text;
BEGIN
    FOR report_row IN SELECT id FROM reports WHERE tracking_code IS NULL LOOP
        code := generate_tracking_code();
        UPDATE reports SET tracking_code = code WHERE id = report_row.id;
    END LOOP;
END $$;

ALTER TABLE reports ALTER COLUMN tracking_code SET DEFAULT generate_tracking_code();
ALTER TABLE reports ALTER COLUMN tracking_code SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS reports_tracking_code_key
    ON reports (tracking_code);

CREATE INDEX IF NOT EXISTS idx_reports_workflow_sla
    ON reports (workflow_status, sla_due_at);

CREATE INDEX IF NOT EXISTS idx_reports_public_map
    ON reports (captured_at DESC)
    WHERE public_visibility
      AND duplicate_of IS NULL
      AND workflow_status IN ('received', 'under_review', 'assigned', 'in_progress', 'resolved');

-- ---------------------------------------------------------------------------
-- Vatandaş zaman çizelgesi
-- ---------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS report_events (
    id                 bigserial        PRIMARY KEY,
    report_id          uuid             NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
    event_type         text             NOT NULL,
    from_status        workflow_status,
    to_status          workflow_status,
    actor_type         text             NOT NULL DEFAULT 'system'
                       CHECK (actor_type IN ('citizen', 'staff', 'field_team', 'system')),
    actor_id           uuid,
    public_note        text,
    internal_note      text,
    payload            jsonb            NOT NULL DEFAULT '{}'::jsonb,
    visible_to_citizen boolean          NOT NULL DEFAULT true,
    created_at         timestamptz      NOT NULL DEFAULT now()
);

COMMENT ON TABLE report_events IS
    'Vatandaş zaman çizelgesi ve denetim olayları. İç notlar visible_to_citizen=false ile saklanır.';

CREATE INDEX IF NOT EXISTS idx_report_events_report
    ON report_events (report_id, created_at ASC, id ASC);

-- İlk "Alındı" olayını her yeni ihbar için otomatik yaz. Böylece tohumlama
-- ve doğrudan SQL eklemeleri de eksiksiz zaman çizelgesi üretir.
CREATE OR REPLACE FUNCTION record_report_initial_event()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    INSERT INTO report_events (
        report_id, event_type, from_status, to_status, actor_type,
        public_note, visible_to_citizen, created_at
    ) VALUES (
        NEW.id, 'received', NULL, NEW.workflow_status, 'citizen',
        'İhbar bize ulaştı.', true, NEW.received_at
    );
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_reports_initial_event ON reports;
CREATE TRIGGER trg_reports_initial_event
    AFTER INSERT ON reports
    FOR EACH ROW EXECUTE FUNCTION record_report_initial_event();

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

DROP TRIGGER IF EXISTS trg_reports_status_change ON reports;
CREATE TRIGGER trg_reports_status_change
    AFTER UPDATE OF workflow_status ON reports
    FOR EACH ROW EXECUTE FUNCTION record_report_status_change();

-- Mevcut ihbarlar için geriye dönük "Alındı" olayı.
INSERT INTO report_events (
    report_id, event_type, from_status, to_status, actor_type,
    public_note, visible_to_citizen, created_at
)
SELECT r.id, 'received', NULL, r.workflow_status, 'citizen',
       'İhbar bize ulaştı.', true, r.received_at
  FROM reports r
 WHERE NOT EXISTS (
     SELECT 1 FROM report_events e WHERE e.report_id = r.id
 );

-- Down Migration
DROP TRIGGER IF EXISTS trg_reports_status_change ON reports;
DROP TRIGGER IF EXISTS trg_reports_initial_event ON reports;
DROP FUNCTION IF EXISTS record_report_status_change();
DROP FUNCTION IF EXISTS record_report_initial_event();
DROP TABLE IF EXISTS report_events;

DROP INDEX IF EXISTS idx_reports_public_map;
DROP INDEX IF EXISTS idx_reports_workflow_sla;
DROP INDEX IF EXISTS reports_tracking_code_key;

ALTER TABLE reports ALTER COLUMN tracking_code DROP DEFAULT;
ALTER TABLE reports DROP CONSTRAINT IF EXISTS reports_source_check;
ALTER TABLE reports
    DROP COLUMN IF EXISTS source,
    DROP COLUMN IF EXISTS public_visibility,
    DROP COLUMN IF EXISTS resolved_at,
    DROP COLUMN IF EXISTS sla_due_at,
    DROP COLUMN IF EXISTS assigned_unit,
    DROP COLUMN IF EXISTS public_area_label,
    DROP COLUMN IF EXISTS workflow_status,
    DROP COLUMN IF EXISTS tracking_code;

DROP FUNCTION IF EXISTS generate_tracking_code();
DROP TYPE IF EXISTS workflow_status;
