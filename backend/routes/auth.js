const express = require('express');
const bcrypt = require('bcryptjs');
const { getDb } = require('../database');
const router = express.Router();

router.get('/login', (req, res) => {
  if (req.session.user) return res.redirect('/jobs');
  res.render('login', { error: null, redirect: req.query.redirect || '/jobs' });
});

router.post('/login', (req, res) => {
  const db = getDb();
  const { email, password, redirect } = req.body;
  const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
  if (!user || !bcrypt.compareSync(password, user.password)) {
    return res.render('login', { error: 'Invalid email or password', redirect: redirect || '/jobs' });
  }
  req.session.user = { id: user.id, email: user.email, role: user.role, full_name: user.full_name };
  if (['hr', 'admin'].includes(user.role)) return res.redirect('/admin/dashboard');
  res.redirect(redirect || '/jobs');
});

router.get('/logout', (req, res) => {
  req.session.destroy(() => res.redirect('/jobs'));
});

module.exports = router;
