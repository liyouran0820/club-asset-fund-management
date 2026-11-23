CREATE TABLE IF NOT EXISTS student_user_accounts (
    user_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    full_name VARCHAR(80) NOT NULL,
    email VARCHAR(190) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    app_slug VARCHAR(64) NOT NULL UNIQUE,
    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS student_clubs (
    club_id CHAR(6) PRIMARY KEY,
    club_name VARCHAR(100) NOT NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS club_system_administrators (
    user_id BIGINT UNSIGNED NOT NULL PRIMARY KEY,
    FOREIGN KEY (user_id) REFERENCES student_user_accounts (user_id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS student_club_memberships (
    membership_id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    user_id BIGINT UNSIGNED NOT NULL,
    club_id CHAR(6) NOT NULL,
    role ENUM('member', 'leader', 'inventory', 'finance') NOT NULL,
    joined_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY member_club (user_id, club_id),
    FOREIGN KEY (user_id) REFERENCES student_user_accounts (user_id),
    FOREIGN KEY (club_id) REFERENCES student_clubs (club_id)
) ENGINE=InnoDB;
