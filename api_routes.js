// api_routes.js
// Usage: require('./api_routes')(app, pool)

const auth = require('./middleware/auth');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const studentContext = require('./middleware/studentContext');
const counselorContext = require('./middleware/counselorContext');


module.exports = function (app, pool) {

  /* ---------- USERS ---------- */

  app.get('/api/users', auth, async (req, res) => {
    try {
      const [rows] = await pool.query(`SELECT * FROM Users LIMIT 100`);
      res.json(rows);
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });

  app.get('/api/users/:id', auth, async (req, res) => {
    try {
      const [rows] = await pool.query(
        `SELECT * FROM Users WHERE User_ID = ?`,
        [req.params.id]
      );
      res.json(rows[0] || null);
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });

  app.post('/api/users', auth, async (req, res) => {
    try {
      const b = req.body;
      const [r] = await pool.query(
        `INSERT INTO Users
         (First_name, Middle_name, Last_name, Email, Phone, Password_hash,
          Role, Consent_status, Status, Created_at)
         VALUES (?,?,?,?,?,?,?,?,?,NOW())`,
        [
          b.first_name, b.middle_name, b.last_name,
          b.email, b.phone, b.password_hash,
          b.role, b.consent_status, b.status
        ]
      );
      res.json({ insertedId: r.insertId });
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });

  app.put('/api/users/:id', auth, async (req, res) => {
    try {
      const b = req.body;
      await pool.query(
        `UPDATE Users SET
         First_name=?, Middle_name=?, Last_name=?, Email=?, Phone=?,
         Role=?, Consent_status=?, Status=?, Updated_at=NOW()
         WHERE User_ID=?`,
        [
          b.first_name, b.middle_name, b.last_name,
          b.email, b.phone,
          b.role, b.consent_status, b.status,
          req.params.id
        ]
      );
      res.json({ ok: true });
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });

  app.delete('/api/users/:id', auth, async (req, res) => {
    try {
      await pool.query(
        `DELETE FROM Users WHERE User_ID=?`,
        [req.params.id]
      );
      res.json({ ok: true });
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });

  /* ---------- STUDENT REGISTRATION ---------- */

  app.post('/api/register/student', async (req, res) => {
    const b = req.body || {};

    if (!b.full_name || !b.email || !b.password) {
      return res.status(400).json({ error: 'full_name, email, password required' });
    }

    const parts = b.full_name.trim().split(/\s+/);
    const first = parts.shift();
    const last = parts.pop() || '';
    const middle = parts.length ? parts.join(' ') : null;

    const passwordHash = await bcrypt.hash(b.password, 10);
    const conn = await pool.getConnection();

    try {
      await conn.beginTransaction();

      const [u] = await conn.query(
        `INSERT INTO Users
         (First_name, Middle_name, Last_name, Email, Phone,
          Password_hash, Role, Consent_status, Status, Created_at)
         VALUES (?,?,?,?,?,'student','granted','active',NOW())`,
        [first, middle, last, b.email, b.phone || null, passwordHash]
      );

      const userId = u.insertId;

      const [s] = await conn.query(
        `INSERT INTO Students
         (First_name, Middle_name, Last_name, Date_of_birth,
          Gender, Department, STUDY_YEAR, Created_at)
         VALUES (?,?,?,?,?,?,?,NOW())`,
        [
          first, middle, last,
          b.date_of_birth || null,
          b.gender || null,
          b.department || null,
          b.year || null
        ]
      );

      const studentId = s.insertId;

      await conn.query(
        `INSERT INTO User_Student (User_ID, Student_ID, Assigned_at)
         VALUES (?,?,NOW())`,
        [userId, studentId]
      );

      await conn.commit();

      res.json({
        success: true,
        user_id: userId,
        student_id: studentId
      });

    } catch (e) {
      await conn.rollback();
      res.status(500).json({ error: e.message });
    } finally {
      conn.release();
    }
  });

  /* ---------- COUNSELORS ---------- */

  app.get('/api/counselors', async (req, res) => {
    try {
      const [rows] = await pool.query(`SELECT * FROM Counselors LIMIT 200`);
      res.json(rows);
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });

  app.post('/api/counselors', async (req, res) => {
    try {
      const b = req.body;
      const [r] = await pool.query(
        `INSERT INTO Counselors
         (Qualifications, Speciality, Bio, Diagnosis, Created_at)
         VALUES (?,?,?,?,NOW())`,
        [b.qualifications, b.speciality, b.bio, b.diagnosis]
      );
      res.json({ insertedId: r.insertId });
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });

  app.put('/api/counselors/:id', async (req, res) => {
    try {
      const b = req.body;
      await pool.query(
        `UPDATE Counselors SET
         Qualifications=?, Speciality=?, Bio=?, Diagnosis=?, Updated_at=NOW()
         WHERE Counselor_ID=?`,
        [b.qualifications, b.speciality, b.bio, b.diagnosis, req.params.id]
      );
      res.json({ ok: true });
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });

  app.delete('/api/counselors/:id', async (req, res) => {
    try {
      await pool.query(
        `DELETE FROM Counselors WHERE Counselor_ID=?`,
        [req.params.id]
      );
      res.json({ ok: true });
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });

  /* ---------- APPOINTMENTS ---------- */

  app.get('/api/appointments', async (req, res) => {
    try {
      const [rows] = await pool.query(
        `SELECT * FROM Appointments
         ORDER BY Schedule_d_time DESC
         LIMIT 200`
      );
      res.json(rows);
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });

  app.post('/api/appointments', async (req, res) => {
    try {
      const b = req.body;
      const [r] = await pool.query(
        `INSERT INTO Appointments
         (Student_ID, Counselor_ID, Schedule_d_time,
          Session_type, Status, Created_at)
         VALUES (?,?,?,?,?,NOW())`,
        [
          b.student_id,
          b.counselor_id,
          b.schedule_d_time,
          b.session_type,
          b.status
        ]
      );
      res.json({ insertedId: r.insertId });
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });

  app.put('/api/appointments/:id', async (req, res) => {
    try {
      const b = req.body;
      await pool.query(
        `UPDATE Appointments SET
         Student_ID=?, Counselor_ID=?, Schedule_d_time=?,
         Session_type=?, Status=?, Updated_at=NOW()
         WHERE Appointment_ID=?`,
        [
          b.student_id,
          b.counselor_id,
          b.schedule_d_time,
          b.session_type,
          b.status,
          req.params.id
        ]
      );
      res.json({ ok: true });
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });

  app.delete('/api/appointments/:id', async (req, res) => {
    try {
      await pool.query(
        `DELETE FROM Appointments WHERE Appointment_ID=?`,
        [req.params.id]
      );
      res.json({ ok: true });
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });

  /* ---------- HABITS ---------- */

  app.get('/api/habits', async (req, res) => {
    try {
      const [rows] = await pool.query(`SELECT * FROM Habits LIMIT 200`);
      res.json(rows);
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });

  app.post('/api/habits', async (req, res) => {
    try {
      const b = req.body;
      const [r] = await pool.query(
        `INSERT INTO Habits (Habit_name, Description, Created_at)
         VALUES (?,?,NOW())`,
        [b.habit_name, b.description]
      );
      res.json({ insertedId: r.insertId });
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });

  /* ---------- HABIT ENTRIES ---------- */

  app.get('/api/habit_entries', async (req, res) => {
    try {
      const [rows] = await pool.query(
        `SELECT * FROM Habit_Entries
         ORDER BY Entry_date DESC
         LIMIT 200`
      );
      res.json(rows);
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });

  app.post('/api/habit_entries', async (req, res) => {
    try {
      const b = req.body;
      const [r] = await pool.query(
        `INSERT INTO Habit_Entries
         (Habit_ID, Student_ID, Value, Notes,
          Reward_granted, Entry_date)
         VALUES (?,?,?,?,?,?)`,
        [
          b.habit_id,
          b.student_id,
          b.value,
          b.notes,
          b.reward_granted,
          b.entry_date
        ]
      );
      res.json({ insertedId: r.insertId });
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });

  /* ---------- EVENT LOG ---------- */

  app.get('/api/event_log', async (req, res) => {
    try {
      const [rows] = await pool.query(
        `SELECT * FROM Event_Log
         ORDER BY Event_date DESC
         LIMIT 200`
      );
      res.json(rows);
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });

  app.post('/api/event_log', async (req, res) => {
    try {
      const b = req.body;
      const [r] = await pool.query(
        `INSERT INTO Event_Log
         (Student_ID, Event_type, Event_date,
          Mood_rating, Score, Notes,
          Self_reflection, Created_at)
         VALUES (?,?,?,?,?,?,?,NOW())`,
        [
          b.student_id,
          b.event_type,
          b.event_date,
          b.mood_rating,
          b.score,
          b.notes,
          b.self_reflection
        ]
      );
      res.json({ insertedId: r.insertId });
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });

  /* ---------- SELF ASSESSMENTS ---------- */

  app.get('/api/self_assessments', async (req, res) => {
    try {
      const [rows] = await pool.query(
        `SELECT * FROM Self_Assessments
         ORDER BY Created_at DESC
         LIMIT 200`
      );
      res.json(rows);
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });

  app.post('/api/self_assessments', async (req, res) => {
    try {
      const b = req.body;
      const [r] = await pool.query(
        `INSERT INTO Self_Assessments
         (Student_ID, Assessment_type, AI_risk_level,
          Historical_data, Completed_at, Created_at)
         VALUES (?,?,?,?,?,NOW())`,
        [
          b.student_id,
          b.assessment_type,
          b.ai_risk_level,
          b.historical_data,
          b.completed_at
        ]
      );
      res.json({ insertedId: r.insertId });
    } catch (e) {
      res.status(500).json({ error: e.message });
    }
  });

  /* ---------- LOGIN ---------- */

  app.post('/api/login', async (req, res) => {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password required' });
    }

    try {
      const [users] = await pool.query(
        `SELECT * FROM Users WHERE Email=?`,
        [email]
      );

      if (!users.length) {
        return res.status(401).json({ error: 'Invalid credentials' });
      }

      const user = users[0];
      const ok = await bcrypt.compare(password, user.Password_hash);

      if (!ok) {
        return res.status(401).json({ error: 'Invalid credentials' });
      }

      const token = jwt.sign(
        { user_id: user.User_ID, role: user.Role },
        process.env.JWT_SECRET,
        { expiresIn: process.env.JWT_EXPIRES_IN }
      );

      res.json({
        success: true,
        token,
        user: {
          user_id: user.User_ID,
          first_name: user.First_name,
          last_name: user.Last_name,
          email: user.Email,
          role: user.Role
        }
      });

    } catch (e) {
      res.status(500).json({ error: 'Server error' });
    }
  });

  app.get('/api/appointments/my', auth, studentContext, async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT * FROM Appointments
       WHERE Student_ID = ?
       ORDER BY Schedule_d_time DESC`,
      [req.student_id]
    );

    res.json(rows);
  } catch (e) {
    res.status(500).json({ error: e.message });
  }});
  app.get(
  '/api/self_assessments/my',
  auth,
  studentContext,
  async (req, res) => {
    try {
      const [rows] = await pool.query(
        `SELECT *
         FROM Self_Assessments
         WHERE Student_ID = ?
         ORDER BY Created_at DESC`,
        [req.student_id]
      );

      res.json(rows);
    } catch (e) {
      console.error(e);
      res.status(500).json({ error: e.message });
    }
  }
);
 /* -------------------------- */
app.get(
  '/api/habit_entries/my',
  auth,
  studentContext,
  async (req, res) => {
    try {
      const [rows] = await pool.query(
        `SELECT *
         FROM Habit_Entries
         WHERE Student_ID = ?
         ORDER BY Entry_date DESC`,
        [req.student_id]
      );

      res.json(rows);
    } catch (e) {
      console.error(e);
      res.status(500).json({ error: e.message });
    }
  }
);
app.post(
  '/api/habit_entries/my',
  auth,
  studentContext,
  async (req, res) => {
    try {
      const b = req.body;

      const [result] = await pool.query(
        `INSERT INTO Habit_Entries
         (Habit_ID, Student_ID, Value, Notes, Reward_granted, Entry_date)
         VALUES (?,?,?,?,?,?)`,
        [
          b.habit_id,
          req.student_id,        // 🔐 from middleware
          b.value,
          b.notes || null,
          b.reward_granted || 0,
          b.entry_date           // YYYY-MM-DD
        ]
      );

      res.json({ insertedId: result.insertId });
    } catch (e) {
      console.error(e);
      res.status(500).json({ error: e.message });
    }
  }
);
 /* ---------------------------- */
app.get(
  '/api/event_log/my',
  auth,
  studentContext,
  async (req, res) => {
    try {
      const [rows] = await pool.query(
        `SELECT *
         FROM Event_Log
         WHERE Student_ID = ?
         ORDER BY Event_date DESC`,
        [req.student_id]
      );

      res.json(rows);
    } catch (e) {
      console.error(e);
      res.status(500).json({ error: e.message });
    }
  }
);
app.post(
  '/api/event_log/my',
  auth,
  studentContext,
  async (req, res) => {
    try {
      const b = req.body;

      const [result] = await pool.query(
        `INSERT INTO Event_Log
         (Student_ID, Event_type, Event_date, Mood_rating, Score, Notes, Self_reflection, Created_at)
         VALUES (?,?,?,?,?,?,?,NOW())`,
        [
          req.student_id,        // 🔐 from middleware
          b.event_type,
          b.event_date,          // YYYY-MM-DD
          b.mood_rating || null,
          b.score || null,
          b.notes || null,
          b.self_reflection || null
        ]
      );

      res.json({ insertedId: result.insertId });
    } catch (e) {
      console.error(e);
      res.status(500).json({ error: e.message });
    }
  }
);
 /* ----------------------- */
app.get(
  '/api/appointments/assigned',
  auth,
  counselorContext,
  async (req, res) => {
    try {
      const [rows] = await pool.query(
        `SELECT *
         FROM Appointments
         WHERE Counselor_ID = ?
         ORDER BY Schedule_d_time DESC`,
        [req.counselor_id]
      );

      res.json(rows);
    } catch (e) {
      console.error(e);
      res.status(500).json({ error: e.message });
    }
  }
);
app.put(
  '/api/appointments/:id/status',
  auth,
  counselorContext,
  async (req, res) => {
    try {
      const { status, notes } = req.body;

      const [result] = await pool.query(
        `UPDATE Appointments
         SET Status = ?, Notes = ?, Updated_at = NOW()
         WHERE Appointment_ID = ?
           AND Counselor_ID = ?`,
        [status, notes || null, req.params.id, req.counselor_id]
      );

      if (result.affectedRows === 0) {
        return res.status(403).json({
          error: 'Not allowed to modify this appointment'
        });
      }

      res.json({ ok: true });
    } catch (e) {
      console.error(e);
      res.status(500).json({ error: e.message });
    }
  }
);





  



};
