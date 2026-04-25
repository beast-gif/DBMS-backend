// middleware/studentContext.js

module.exports = async function studentContext(req, res, next) {
  try {
    const pool = req.app.get('db');

    // user_id comes from JWT (auth middleware)
    const userId = req.user.user_id;

    const [rows] = await pool.query(
      `SELECT Student_ID FROM User_Student WHERE User_ID = ?`,
      [userId]
    );

    if (!rows.length) {
      return res.status(403).json({ error: 'Student account not found' });
    }

    // attach student_id to request
    req.student_id = rows[0].Student_ID;

    next();
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to resolve student context' });
  }
};
