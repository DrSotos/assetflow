ALTER TABLE employee_offboardings
    ADD COLUMN departure_type VARCHAR(20),
    ADD COLUMN departure_notes VARCHAR(2000),
    ADD CONSTRAINT chk_offboarding_departure_type
        CHECK (departure_type IN ('RESIGNATION', 'DISMISSAL', 'END_OF_CONTRACT', 'OTHER'));

CREATE INDEX idx_offboarding_history ON employee_offboardings (created_at DESC, id DESC)
    WHERE completed_at IS NOT NULL OR cancelled_at IS NOT NULL;
