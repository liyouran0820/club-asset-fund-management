CREATE TABLE IF NOT EXISTS club_join_applications (
 application_id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
 user_id BIGINT UNSIGNED NOT NULL,
 club_id CHAR(6) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
 message TEXT NOT NULL,
 status ENUM('pending','approved','rejected') NOT NULL DEFAULT 'pending',
 applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
 reviewed_by BIGINT UNSIGNED NULL,
 reviewed_at DATETIME NULL,
 review_note TEXT NULL,
 UNIQUE KEY user_club (user_id,club_id),
 KEY club_status_time (club_id,status,applied_at),
 FOREIGN KEY (user_id) REFERENCES student_user_accounts(user_id),
 FOREIGN KEY (club_id) REFERENCES student_clubs(club_id),
 FOREIGN KEY (reviewed_by) REFERENCES student_user_accounts(user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
