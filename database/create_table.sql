-- ใช้ไฟล์นี้เฉพาะตอนสร้างฐานข้อมูลใหม่ตั้งแต่ศูนย์
-- (ถ้ามีตาราง Students อยู่แล้ว ให้ใช้ upgrade_v2.sql แทน)
CREATE TABLE dbo.Students (
    id           INT IDENTITY(1,1) PRIMARY KEY,
    student_code NVARCHAR(20)  NULL,
    name         NVARCHAR(100) NOT NULL,
    email        NVARCHAR(100) NOT NULL,
    phone        NVARCHAR(20)  NULL,
    major        NVARCHAR(100) NULL,
    year_level   TINYINT       NULL,
    gpa          DECIMAL(3,2)  NULL,
    status       NVARCHAR(20)  NOT NULL CONSTRAINT DF_Students_status DEFAULT N'active',
    created_at   DATETIME2     DEFAULT SYSUTCDATETIME(),
    updated_at   DATETIME2     NULL
);
CREATE UNIQUE INDEX UX_Students_email ON dbo.Students(email);
CREATE UNIQUE INDEX UX_Students_code  ON dbo.Students(student_code) WHERE student_code IS NOT NULL;

INSERT INTO dbo.Students (student_code, name, email, phone, major, year_level, gpa, status) VALUES
(N'67020001', N'กิตติพงษ์ ศรีสุข', N'kittipong@example.com', N'0812345601', N'วิทยาการคอมพิวเตอร์', 1, 3.45, N'active'),
(N'66020002', N'ณัฐธิดา วงศ์ใหญ่', N'nattida@example.com',   N'0812345602', N'เทคโนโลยีสารสนเทศ',  2, 3.80, N'active'),
(N'65020003', N'ธนากร มั่นคง',     N'thanakorn@example.com', N'0812345603', N'วิศวกรรมซอฟต์แวร์',  3, 2.95, N'active'),
(N'64020004', N'พิมพ์ชนก แก้วดี',   N'pimchanok@example.com', N'0812345604', N'วิทยาการคอมพิวเตอร์', 4, 3.62, N'graduated'),
(N'66020005', N'อนุชา บุญมา',      N'anucha@example.com',    N'0812345605', N'ภูมิสารสนเทศ',       2, 2.40, N'leave');

SELECT * FROM dbo.Students;
