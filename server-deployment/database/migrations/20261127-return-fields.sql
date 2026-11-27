-- Select the project database first. Back it up before applying.
-- Run this ALTER once only; no database or existing table is recreated.
ALTER TABLE inventory_borrowing_and_issuance_request_items
 ADD COLUMN reported_return_condition ENUM('intact','damaged','lost') NULL,
 ADD COLUMN return_reported_at DATETIME NULL,
 ADD COLUMN return_notes TEXT NULL,
 ADD COLUMN return_inspected_at DATETIME NULL,
 ADD COLUMN return_inspection_notes TEXT NULL;

-- Copy existing return declarations from stored documents into the new fields.
-- Only NULL target fields are filled. Existing structured values are preserved.
UPDATE inventory_borrowing_and_issuance_request_items i
JOIN club_business_documents d
 ON d.document_type='borrow' AND JSON_VALID(d.payload)
 AND JSON_UNQUOTE(JSON_EXTRACT(d.payload,'$.document'))='execution'
 AND CAST(JSON_UNQUOTE(JSON_EXTRACT(d.payload,'$._loanItemId')) AS UNSIGNED)=i.loan_item_id
SET i.reported_return_condition=COALESCE(i.reported_return_condition,
 CASE WHEN JSON_UNQUOTE(JSON_EXTRACT(d.payload,'$.reportedReturnCondition')) IN ('intact','damaged','lost')
 THEN JSON_UNQUOTE(JSON_EXTRACT(d.payload,'$.reportedReturnCondition')) END),
 i.return_reported_at=COALESCE(i.return_reported_at,STR_TO_DATE(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(d.payload,'$.returnReportedAt')),'null'),'%Y-%m-%dT%H:%i:%s')),
 i.return_notes=COALESCE(i.return_notes,NULLIF(JSON_UNQUOTE(JSON_EXTRACT(d.payload,'$.returnNotes')),'null')),
 i.return_inspected_at=COALESCE(i.return_inspected_at,STR_TO_DATE(NULLIF(JSON_UNQUOTE(JSON_EXTRACT(d.payload,'$.returnVerifiedAt')),'null'),'%Y-%m-%dT%H:%i:%s')),
 i.return_inspection_notes=COALESCE(i.return_inspection_notes,NULLIF(JSON_UNQUOTE(JSON_EXTRACT(d.payload,'$.returnInspectionNotes')),'null'));
