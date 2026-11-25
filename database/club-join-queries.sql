-- Read-only examples. Choose the correct database in your SQL client first.
SET @club_id='AB0012';
SET @user_id=1; -- Replace with the actual user ID.

-- 1. Pending applications for one club (server must check president/admin permission).
SELECT a.application_id,u.full_name,u.email,a.message,a.applied_at
FROM club_join_applications a
JOIN student_user_accounts u ON u.user_id=a.user_id
WHERE a.club_id=@club_id AND a.status='pending'
ORDER BY a.applied_at;

-- 2. All applications, intended for the system administrator.
SELECT a.application_id,c.club_name,u.full_name,u.email,a.status,a.applied_at,
       reviewer.full_name AS reviewed_by_name,a.reviewed_at,a.review_note
FROM club_join_applications a
JOIN student_clubs c ON c.club_id=a.club_id
JOIN student_user_accounts u ON u.user_id=a.user_id
LEFT JOIN student_user_accounts reviewer ON reviewer.user_id=a.reviewed_by
ORDER BY a.applied_at DESC;

-- 3. A user's own application results.
SELECT a.application_id,c.club_name,a.status,a.applied_at,a.reviewed_at,a.review_note
FROM club_join_applications a
JOIN student_clubs c ON c.club_id=a.club_id
WHERE a.user_id=@user_id;

-- 4. Pending counts for notifications or badges.
SELECT club_id,COUNT(*) AS pending_count FROM club_join_applications
WHERE status='pending' GROUP BY club_id;

-- 5. Confirm approved membership exists.
SELECT u.user_id,u.email,m.club_id,m.member_role,m.joined_on
FROM student_club_memberships m JOIN student_user_accounts u ON u.user_id=m.user_id
WHERE m.user_id=@user_id AND m.club_id=@club_id;
