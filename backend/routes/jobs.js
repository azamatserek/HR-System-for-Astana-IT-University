const express = require('express');
const { getDb } = require('../database');
const router = express.Router();

router.get('/', (req, res) => {
  const db = getDb();
  const { search, department, type } = req.query;
  let sql = "SELECT j.*, (SELECT COUNT(*) FROM applications a WHERE a.job_id = j.id) as application_count FROM jobs j WHERE j.status = 'active'";
  const params = [];

  if (search) {
    sql += ' AND (j.title LIKE ? OR j.department LIKE ? OR j.description LIKE ?)';
    params.push('%' + search + '%', '%' + search + '%', '%' + search + '%');
  }
  if (department) { sql += ' AND j.department = ?'; params.push(department); }
  if (type) { sql += ' AND j.type = ?'; params.push(type); }
  sql += ' ORDER BY j.created_at DESC';

  const jobs = db.prepare(sql).all(...params);
  const departments = db.prepare("SELECT DISTINCT department FROM jobs WHERE status = 'active'").all();
  res.render('jobs/list', { jobs, departments, search: search || '', department: department || '', type: type || '' });
});

router.get('/:id', (req, res) => {
  const db = getDb();
  const job = db.prepare("SELECT * FROM jobs WHERE id = ? AND status = 'active'").get(req.params.id);
  if (!job) return res.render('error', { message: 'Vacancy not found or no longer active.' });
  db.prepare('INSERT INTO job_views (job_id) VALUES (?)').run(job.id);
  job.required_documents = job.required_documents ? JSON.parse(job.required_documents) : [];
  res.render('jobs/detail', { job });
});

module.exports = router;
