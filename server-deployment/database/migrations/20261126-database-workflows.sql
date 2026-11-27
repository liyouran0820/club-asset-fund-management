-- Additive migration. Run in the selected project database after its 18 base tables.
CREATE TABLE IF NOT EXISTS club_business_documents (
 document_id VARCHAR(80) CHARACTER SET ascii COLLATE ascii_bin NOT NULL PRIMARY KEY,
 club_id CHAR(6) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 owner_club_id CHAR(6) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 actor_user_id BIGINT UNSIGNED NOT NULL,
 document_type VARCHAR(24) NOT NULL,
 document_status VARCHAR(40) NOT NULL,
 entity_kind VARCHAR(64) NOT NULL,
 entity_id BIGINT UNSIGNED NOT NULL,
 payload MEDIUMTEXT NOT NULL,
 revision INT UNSIGNED NOT NULL DEFAULT 1,
 created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 KEY business_club_type (club_id,document_type),
 KEY business_owner_status (owner_club_id,document_status),
 KEY business_entity (entity_kind,entity_id),
 CONSTRAINT business_document_club_fk FOREIGN KEY (club_id) REFERENCES student_clubs(club_id),
 CONSTRAINT business_document_owner_fk FOREIGN KEY (owner_club_id) REFERENCES student_clubs(club_id),
 CONSTRAINT business_document_actor_fk FOREIGN KEY (actor_user_id) REFERENCES student_user_accounts(user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS club_notification_states (
 user_id BIGINT UNSIGNED NOT NULL,
 club_id CHAR(6) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 state_json MEDIUMTEXT NOT NULL,
 updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 PRIMARY KEY (user_id,club_id),
 CONSTRAINT notification_state_user_fk FOREIGN KEY (user_id) REFERENCES student_user_accounts(user_id),
 CONSTRAINT notification_state_club_fk FOREIGN KEY (club_id) REFERENCES student_clubs(club_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
