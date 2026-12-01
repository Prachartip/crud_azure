const { app } = require('@azure/functions');
const sql = require('mssql');

// ค่า SQL_CONNECTION_STRING ตั้งใน Azure Portal > Static Web App > Environment variables
let poolPromise;
function getPool() {
  if (!poolPromise) {
    poolPromise = sql.connect(process.env.SQL_CONNECTION_STRING).catch(err => {
      poolPromise = null;
      throw err;
    });
  }
  return poolPromise;
}

const json = (status, body) => ({ status, jsonBody: body });
const STATUSES = ['active', 'graduated', 'leave', 'dropped'];
const COLS = 'id, student_code, name, email, phone, major, year_level, gpa, status, created_at, updated_at';

// ตรวจสอบและทำความสะอาดข้อมูลที่ส่งมา คืนค่า { data } หรือ { error }
function clean(b = {}) {
  const s = v => (v === undefined || v === null ? '' : String(v).trim());
  const d = {
    student_code: s(b.student_code) || null,
    name: s(b.name),
    email: s(b.email).toLowerCase(),
    phone: s(b.phone) || null,
    major: s(b.major) || null,
    year_level: s(b.year_level) === '' ? null : Number(b.year_level),
    gpa: s(b.gpa) === '' ? null : Number(b.gpa),
    status: s(b.status) || 'active'
  };
  if (!d.name) return { error: 'กรุณากรอกชื่อ-นามสกุล' };
  if (d.name.length > 100) return { error: 'ชื่อยาวเกิน 100 ตัวอักษร' };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)) return { error: 'รูปแบบอีเมลไม่ถูกต้อง' };
  if (d.student_code && !/^[0-9A-Za-z-]{1,20}$/.test(d.student_code)) return { error: 'รหัสนักศึกษาต้องเป็นตัวเลข/ตัวอักษร ไม่เกิน 20 ตัว' };
  if (d.phone && !/^[0-9+\- ]{6,20}$/.test(d.phone)) return { error: 'เบอร์โทรไม่ถูกต้อง' };
  if (d.year_level !== null && !(Number.isInteger(d.year_level) && d.year_level >= 1 && d.year_level <= 8)) return { error: 'ชั้นปีต้องอยู่ระหว่าง 1–8' };
  if (d.gpa !== null && !(d.gpa >= 0 && d.gpa <= 4)) return { error: 'GPA ต้องอยู่ระหว่าง 0.00–4.00' };
  if (!STATUSES.includes(d.status)) return { error: 'สถานะไม่ถูกต้อง' };
  return { data: d };
}

function bind(req, d) {
  return req
    .input('student_code', sql.NVarChar(20), d.student_code)
    .input('name', sql.NVarChar(100), d.name)
    .input('email', sql.NVarChar(100), d.email)
    .input('phone', sql.NVarChar(20), d.phone)
    .input('major', sql.NVarChar(100), d.major)
    .input('year_level', sql.TinyInt, d.year_level)
    .input('gpa', sql.Decimal(3, 2), d.gpa)
    .input('status', sql.NVarChar(20), d.status);
}

const INSERT_SQL = `INSERT INTO Students (student_code, name, email, phone, major, year_level, gpa, status)
  OUTPUT INSERTED.${COLS.split(', ').join(', INSERTED.')}
  VALUES (@student_code, @name, @email, @phone, @major, @year_level, @gpa, @status)`;

function friendly(err) {
  // 2627 / 2601 = ข้อมูลซ้ำกับ unique index
  if (err && (err.number === 2627 || err.number === 2601)) {
    const m = String(err.message);
    if (m.includes('code')) return json(409, { error: 'รหัสนักศึกษานี้มีอยู่แล้ว' });
    return json(409, { error: 'อีเมลนี้มีอยู่แล้วในระบบ' });
  }
  return json(500, { error: err.message });
}

app.http('students', {
  methods: ['GET', 'POST', 'PUT', 'DELETE'],
  authLevel: 'anonymous',
  route: 'students/{id?}',
  handler: async (request, context) => {
    try {
      const pool = await getPool();
      const id = request.params.id ? parseInt(request.params.id, 10) : null;
      if (request.params.id && !Number.isInteger(id)) return json(400, { error: 'id ไม่ถูกต้อง' });

      // ---------- READ ----------
      if (request.method === 'GET') {
        if (id) {
          const r = await pool.request().input('id', sql.Int, id)
            .query(`SELECT ${COLS} FROM Students WHERE id = @id`);
          return r.recordset.length ? json(200, r.recordset[0]) : json(404, { error: 'ไม่พบข้อมูล' });
        }
        const r = await pool.request().query(`SELECT ${COLS} FROM Students ORDER BY id DESC`);
        return json(200, r.recordset);
      }

      // ---------- CREATE (1 รายการ หรือ นำเข้าหลายรายการเป็น array) ----------
      if (request.method === 'POST') {
        const body = await request.json().catch(() => null);
        if (!body) return json(400, { error: 'ข้อมูลไม่ถูกต้อง' });

        if (Array.isArray(body)) {
          if (body.length === 0) return json(400, { error: 'ไม่มีข้อมูลให้นำเข้า' });
          if (body.length > 500) return json(400, { error: 'นำเข้าได้ครั้งละไม่เกิน 500 แถว' });
          const rows = [];
          for (let i = 0; i < body.length; i++) {
            const c = clean(body[i]);
            if (c.error) return json(400, { error: `แถวที่ ${i + 1}: ${c.error}` });
            rows.push(c.data);
          }
          const tx = new sql.Transaction(pool);
          await tx.begin();
          try {
            const created = [];
            for (const d of rows) {
              const r = await bind(new sql.Request(tx), d).query(INSERT_SQL);
              created.push(r.recordset[0]);
            }
            await tx.commit();
            return json(201, { created: created.length, rows: created });
          } catch (e) {
            await tx.rollback().catch(() => {});
            throw e;
          }
        }

        const c = clean(body);
        if (c.error) return json(400, { error: c.error });
        const r = await bind(pool.request(), c.data).query(INSERT_SQL);
        return json(201, r.recordset[0]);
      }

      // ---------- UPDATE ----------
      if (request.method === 'PUT') {
        if (!id) return json(400, { error: 'ต้องระบุ id' });
        const c = clean(await request.json().catch(() => ({})));
        if (c.error) return json(400, { error: c.error });
        const r = await bind(pool.request().input('id', sql.Int, id), c.data).query(
          `UPDATE Students SET student_code=@student_code, name=@name, email=@email, phone=@phone,
             major=@major, year_level=@year_level, gpa=@gpa, status=@status, updated_at=SYSUTCDATETIME()
           OUTPUT INSERTED.${COLS.split(', ').join(', INSERTED.')}
           WHERE id=@id`);
        return r.recordset.length ? json(200, r.recordset[0]) : json(404, { error: 'ไม่พบข้อมูล' });
      }

      // ---------- DELETE (1 รายการ หรือ หลายรายการด้วย body {ids:[...]}) ----------
      if (request.method === 'DELETE') {
        if (id) {
          const r = await pool.request().input('id', sql.Int, id)
            .query('DELETE FROM Students WHERE id = @id');
          return r.rowsAffected[0] ? json(200, { deleted: 1 }) : json(404, { error: 'ไม่พบข้อมูล' });
        }
        const body = await request.json().catch(() => ({}));
        const ids = (body.ids || []).map(Number).filter(Number.isInteger);
        if (!ids.length) return json(400, { error: 'ไม่ได้เลือกรายการที่จะลบ' });
        if (ids.length > 500) return json(400, { error: 'ลบได้ครั้งละไม่เกิน 500 รายการ' });
        const req = pool.request();
        const names = ids.map((v, i) => { req.input('id' + i, sql.Int, v); return '@id' + i; });
        const r = await req.query(`DELETE FROM Students WHERE id IN (${names.join(',')})`);
        return json(200, { deleted: r.rowsAffected[0] });
      }

      return json(405, { error: 'Method not allowed' });
    } catch (err) {
      context.error(err);
      return friendly(err);
    }
  }
});
