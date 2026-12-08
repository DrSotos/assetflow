ALTER TABLE it_requests
    ADD COLUMN equipment_assignment_id UUID UNIQUE REFERENCES asset_assignments(id),
    ADD COLUMN license_assignment_id UUID UNIQUE REFERENCES license_assignments(id),
    DROP CONSTRAINT chk_it_request_kind,
    DROP CONSTRAINT chk_it_request_status,
    ADD CONSTRAINT chk_it_request_kind CHECK (
        (kind = 'PROBLEM' AND asset_id IS NOT NULL AND status IN ('PENDING', 'ACCEPTED', 'REJECTED'))
        OR (kind IN ('EQUIPMENT', 'SOFTWARE') AND asset_id IS NULL
            AND status IN ('PENDING', 'APPROVED', 'REJECTED', 'FULFILLED'))
    ),
    ADD CONSTRAINT chk_it_request_fulfillment CHECK (
        (status <> 'FULFILLED' AND equipment_assignment_id IS NULL AND license_assignment_id IS NULL)
        OR (status = 'FULFILLED' AND kind = 'EQUIPMENT' AND equipment_assignment_id IS NOT NULL AND license_assignment_id IS NULL)
        OR (status = 'FULFILLED' AND kind = 'SOFTWARE' AND license_assignment_id IS NOT NULL AND equipment_assignment_id IS NULL)
    );

UPDATE permissions SET description = 'Report problems with your assigned equipment and request new equipment or software'
    WHERE code = 'REQUEST_SUBMIT';
UPDATE permissions SET description = 'Review, decide and fulfill employee IT requests'
    WHERE code = 'REQUEST_TRIAGE';
