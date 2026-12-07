ALTER TABLE asset_assignments
    DROP CONSTRAINT chk_assignment_status,
    ADD CONSTRAINT chk_assignment_status CHECK (status IN ('ACTIVE', 'RETURNED', 'TRANSFERRED', 'CANCELLED'));
