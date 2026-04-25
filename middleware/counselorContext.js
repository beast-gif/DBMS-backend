// middleware/counselorContext.js

module.exports = async function counselorContext(req, res, next) {
  try {
    const pool = req.app.get('db');
    const userId = req.user.user_id;

    const [rows] = await pool.query(
      `SELECT Counselor_ID FROM Counselors WHERE User_ID = ?`,
      [userId]
    );

    if (!rows.length) {
      return res.status(403).json({ error: 'Counselor account not found' });
    }

    // Attach counselor_id to request
    req.counselor_id = rows[0].Counselor_ID;

    next();
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to resolve counselor context' });
  }
};
