-- Select your intended project database before running this script.
-- Adds club IDs not already present. Existing clubs/names are left unchanged.
-- Does not add users, presidents, memberships or business records.
SET NAMES utf8mb4;
START TRANSACTION;
INSERT INTO student_clubs (club_id, club_name)
SELECT s.club_id, s.club_name
FROM (
    SELECT 'AB0012' AS club_id, '摄影社' AS club_name
    UNION ALL SELECT 'AB0013', '桌游社'
    UNION ALL SELECT 'AB0014', '创新社'
    UNION ALL SELECT 'AB0015', '音乐社'
    UNION ALL SELECT 'AB0016', '户外探索社'
    UNION ALL SELECT 'AB0017', '电影社'
    UNION ALL SELECT 'AB0018', '舞蹈社'
    UNION ALL SELECT 'AB0019', '志愿服务社'
    UNION ALL SELECT 'AB0020', '羽毛球社'
    UNION ALL SELECT 'AB0021', '文学与写作社'
) AS s
WHERE NOT EXISTS (
    SELECT 1 FROM student_clubs AS c WHERE c.club_id = s.club_id
);
COMMIT;

SELECT club_id, club_name FROM student_clubs
WHERE club_id IN ('AB0012','AB0013','AB0014','AB0015','AB0016',
                  'AB0017','AB0018','AB0019','AB0020','AB0021')
ORDER BY club_id;
