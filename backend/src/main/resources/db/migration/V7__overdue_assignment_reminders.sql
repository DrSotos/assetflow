ALTER TABLE asset_assignments ADD COLUMN overdue_reminder_for DATE;

CREATE INDEX idx_assignments_active_due ON asset_assignments (expected_return_date, id)
    WHERE status = 'ACTIVE' AND expected_return_date IS NOT NULL;
