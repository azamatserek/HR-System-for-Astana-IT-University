const express = require('express');
const bcrypt = require('bcryptjs');
const { getDb } = require('../database');
const { requireHR, requireAdmin } = require('../middleware/auth');
const router = express.Router();

router.get('/dashboard', requireHR, (req, res) => {
  const db = getDb();
  const stats = {
    totalJobs: db.prepare("SELECT COUNT(*) as c FROM jobs WHERE status = 'active'").get().c,
    totalApplications: db.prepare('SELECT COUNT(*) as c FROM applications').get().c,
    newApplications: db.prepare("SELECT COUNT(*) as c FROM applications WHERE status = 'new'").get().c,
    totalViews: db.prepare('SELECT COUNT(*) as c FROM job_views').get().c
  };
  const recentApplications = db.prepare(
    'SELECT a.*, j.title as job_title FROM applications a JOIN jobs j ON a.job_id = j.id ORDER BY a.created_at DESC LIMIT 8'
  ).all();
  const jobStats = db.prepare(
    'SELECT j.id, j.title, j.department, j.status, (SELECT COUNT(*) FROM applications a WHERE a.job_id = j.id) as app_count, (SELECT COUNT(*) FROM job_views v WHERE v.job_id = j.id) as view_count FROM jobs j ORDER BY app_count DESC LIMIT 6'
  ).all();
  res.render('admin/dashboard', { stats, recentApplications, jobStats });
});

router.get('/jobs', requireHR, (req, res) => {
  const db = getDb();
  const jobs = db.prepare(
    'SELECT j.*, (SELECT COUNT(*) FROM applications a WHERE a.job_id = j.id) as app_count, (SELECT COUNT(*) FROM applications a WHERE a.job_id = j.id AND a.status = "new") as new_count, (SELECT COUNT(*) FROM job_views v WHERE v.job_id = j.id) as view_count FROM jobs j ORDER BY j.created_at DESC'
  ).all();
  res.render('admin/jobs', { jobs });
});

router.get('/jobs/new', requireHR, (req, res) => {
  res.render('admin/job-form', { job: null, error: null });
});

router.post('/jobs/new', requireHR, (req, res) => {
  const db = getDb();
  const { title, department, type, location, description, requirements, salary_from, salary_to, currency, deadline, status } = req.body;
  let docs = req.body.required_documents || [];
  if (!Array.isArray(docs)) docs = [docs];
  docs = docs.filter(d => d && d.trim());

  if (!title || !department || !description || !requirements) {
    return res.render('admin/job-form', { job: req.body, error: 'Please fill all required fields.' });
  }

  db.prepare(
    'INSERT INTO jobs (title,department,type,location,description,requirements,salary_from,salary_to,currency,required_documents,deadline,status,created_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)'
  ).run(title, department, type || 'full-time', location || 'Astana, Kazakhstan', description, requirements,
    salary_from || null, salary_to || null, currency || 'KZT', JSON.stringify(docs), deadline || null, status || 'active', req.session.user.id);

  res.redirect('/admin/jobs');
});

router.get('/jobs/:id/edit', requireHR, (req, res) => {
  const db = getDb();
  const job = db.prepare('SELECT * FROM jobs WHERE id = ?').get(req.params.id);
  if (!job) return res.render('error', { message: 'Job not found.' });
  job.required_documents = job.required_documents ? JSON.parse(job.required_documents) : [];
  res.render('admin/job-form', { job, error: null });
});

router.post('/jobs/:id/edit', requireHR, (req, res) => {
  const db = getDb();
  const { title, department, type, location, description, requirements, salary_from, salary_to, currency, deadline, status } = req.body;
  let docs = req.body.required_documents || [];
  if (!Array.isArray(docs)) docs = [docs];
  docs = docs.filter(d => d && d.trim());

  db.prepare(
    "UPDATE jobs SET title=?,department=?,type=?,location=?,description=?,requirements=?,salary_from=?,salary_to=?,currency=?,required_documents=?,deadline=?,status=?,updated_at=datetime('now') WHERE id=?"
  ).run(title, department, type, location, description, requirements,
    salary_from || null, salary_to || null, currency, JSON.stringify(docs), deadline || null, status, req.params.id);

  res.redirect('/admin/jobs');
});

router.post('/jobs/:id/delete', requireHR, (req, res) => {
  const db = getDb();
  db.prepare("UPDATE jobs SET status = 'closed' WHERE id = ?").run(req.params.id);
  res.redirect('/admin/jobs');
});

router.get('/users', requireAdmin, (req, res) => {
  const db = getDb();
  const users = db.prepare('SELECT id, email, full_name, role, created_at FROM users ORDER BY created_at DESC').all();
  res.render('admin/users', { users, error: null, success: null });
});

router.post('/users/new', requireAdmin, (req, res) => {
  const db = getDb();
  const { email, password, full_name, role } = req.body;
  try {
    const hashed = bcrypt.hashSync(password, 10);
    db.prepare('INSERT INTO users (email,password,full_name,role) VALUES (?,?,?,?)').run(email, hashed, full_name, role);
    const users = db.prepare('SELECT id, email, full_name, role, created_at FROM users ORDER BY created_at DESC').all();
    res.render('admin/users', { users, error: null, success: 'User ' + email + ' created.' });
  } catch (e) {
    const users = db.prepare('SELECT id, email, full_name, role, created_at FROM users ORDER BY created_at DESC').all();
    res.render('admin/users', { users, error: 'Email already exists.', success: null });
  }
});

module.exports = router;
