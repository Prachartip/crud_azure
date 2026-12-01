-- =====================================================================
-- อัปเกรดตาราง Students ให้รองรับเว็บเวอร์ชัน 2
-- วิธีใช้: Azure Portal > Studentdb > Query editor > New query > วางทั้งไฟล์ > Run
-- รันได้ครั้งเดียว (ถ้ารันซ้ำจะข้ามส่วนที่มีอยู่แล้ว)
-- =====================================================================

-- 1) เพิ่มคอลัมน์ใหม่ (ถ้ายังไม่มี)
IF COL_LENGTH('dbo.Students', 'student_code') IS NULL
    ALTER TABLE dbo.Students ADD student_code NVARCHAR(20) NULL;
IF COL_LENGTH('dbo.Students', 'phone') IS NULL
    ALTER TABLE dbo.Students ADD phone NVARCHAR(20) NULL;
IF COL_LENGTH('dbo.Students', 'year_level') IS NULL
    ALTER TABLE dbo.Students ADD year_level TINYINT NULL;
IF COL_LENGTH('dbo.Students', 'gpa') IS NULL
    ALTER TABLE dbo.Students ADD gpa DECIMAL(3,2) NULL;
IF COL_LENGTH('dbo.Students', 'status') IS NULL
    ALTER TABLE dbo.Students ADD status NVARCHAR(20) NOT NULL
        CONSTRAINT DF_Students_status DEFAULT N'active';
IF COL_LENGTH('dbo.Students', 'updated_at') IS NULL
    ALTER TABLE dbo.Students ADD updated_at DATETIME2 NULL;

-- 2) เติมค่าให้ข้อมูลเดิม + กันอีเมล/รหัสซ้ำ
--    (ใช้ EXEC เพื่อให้รันได้ในการกด Run ครั้งเดียว)
EXEC(N'
UPDATE dbo.Students
SET student_code = COALESCE(student_code, RIGHT(''00000000'' + CAST(id AS NVARCHAR(10)), 8)),
    year_level   = COALESCE(year_level, 1);

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = ''UX_Students_email'')
    CREATE UNIQUE INDEX UX_Students_email ON dbo.Students(email);

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = ''UX_Students_code'')
    CREATE UNIQUE INDEX UX_Students_code ON dbo.Students(student_code) WHERE student_code IS NOT NULL;
');

-- 3) ข้อมูลตัวอย่างเพิ่มเติม (เพิ่มเฉพาะที่ยังไม่มี)
EXEC(N'
INSERT INTO dbo.Students (student_code, name, email, phone, major, year_level, gpa, status)
SELECT v.* FROM (VALUES
 (N''67020001'', N''กิตติพงษ์ ศรีสุข'',   N''kittipong@example.com'', N''0812345601'', N''วิทยาการคอมพิวเตอร์'', 1, 3.45, N''active''),
 (N''66020002'', N''ณัฐธิดา วงศ์ใหญ่'',   N''nattida@example.com'',   N''0812345602'', N''เทคโนโลยีสารสนเทศ'',  2, 3.80, N''active''),
 (N''65020003'', N''ธนากร มั่นคง'',       N''thanakorn@example.com'', N''0812345603'', N''วิศวกรรมซอฟต์แวร์'',  3, 2.95, N''active''),
 (N''64020004'', N''พิมพ์ชนก แก้วดี'',     N''pimchanok@example.com'', N''0812345604'', N''วิทยาการคอมพิวเตอร์'', 4, 3.62, N''graduated''),
 (N''66020005'', N''อนุชา บุญมา'',        N''anucha@example.com'',    N''0812345605'', N''ภูมิสารสนเทศ'',       2, 2.40, N''leave''),
 (N''67020006'', N''วรรณา ทองคำ'',        N''wanna@example.com'',     N''0812345606'', N''เทคโนโลยีสารสนเทศ'',  1, 3.10, N''active''),
 (N''65020007'', N''ภานุวัฒน์ จันทร์เพ็ญ'', N''panuwat@example.com'',   N''0812345607'', N''วิศวกรรมซอฟต์แวร์'',  3, 3.95, N''active''),
 (N''67020008'', N''ศิริพร ใจงาม'',       N''siriporn@example.com'',  N''0812345608'', N''ภูมิสารสนเทศ'',       1, 2.75, N''active'')
) AS v(student_code, name, email, phone, major, year_level, gpa, status)
WHERE NOT EXISTS (SELECT 1 FROM dbo.Students s WHERE s.email = v.email OR s.student_code = v.student_code);
');

SELECT * FROM dbo.Students ORDER BY id;
