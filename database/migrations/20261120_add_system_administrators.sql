-- Apply in the project database after importing database/schema.sql.
CREATE TABLE IF NOT EXISTS club_system_administrators (
    user_id BIGINT UNSIGNED NOT NULL,
    PRIMARY KEY (user_id),
    CONSTRAINT fk_club_system_administrators_user
        FOREIGN KEY (user_id) REFERENCES student_user_accounts (user_id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- System administrator bootstrap for the project schema.
-- A new password is returned only when this import creates the account.
SET @club_admin_password = NULL, @club_admin_salt = NULL;
-- Both branches use the database server's cryptographic random generator.
/*!50700 SET @club_admin_password = LOWER(HEX(RANDOM_BYTES(24))), @club_admin_salt = LOWER(HEX(RANDOM_BYTES(16))) */;
/*M!101000 SET @club_admin_password = LOWER(HEX(RANDOM_BYTES(24))), @club_admin_salt = LOWER(HEX(RANDOM_BYTES(16))) */;

START TRANSACTION;
INSERT INTO student_user_accounts (full_name, email, password_hash)
SELECT 'System Administrator', 'admin@email.com',
    CONCAT('club-sql-admin:', @club_admin_salt, ':', SHA2(CONCAT(@club_admin_salt, ':', @club_admin_password), 256))
WHERE @club_admin_password IS NOT NULL
  AND NOT EXISTS (SELECT 1 FROM student_user_accounts WHERE email = 'admin@email.com');

SET @club_created_admin_id = IF(ROW_COUNT() = 1, LAST_INSERT_ID(), NULL);
INSERT INTO club_system_administrators (user_id)
SELECT @club_created_admin_id WHERE @club_created_admin_id IS NOT NULL;
COMMIT;

SELECT
    CASE
        WHEN @club_created_admin_id IS NOT NULL THEN 'Administrator created. Save this password now.'
        WHEN @club_admin_password IS NULL THEN 'Use php tools/create-system-admin.php on this database version.'
        ELSE 'Account already exists. No password or permission was changed.'
    END AS setup_status,
    'admin' AS username,
    'admin@email.com' AS email,
    IF(@club_created_admin_id IS NULL, NULL, @club_admin_password) AS password;
