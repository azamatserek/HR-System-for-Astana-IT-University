const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { getDb } = require('../database');
const { requireHR } = require('../middleware/auth');
const router = express.Router();

function getUpload(jobId) {
  const storage = multer.diskStorage({
    destination(req, file, cb) {
      const dir = path.join(__dirname, '../../uploads', 'job_' + jobId);
      if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
      cb(null, dir);
    },
    filename(req, file, cb) {
      const unique = Date.now() + '-' + Math.round(Math.random() * 1e9);
      cb(null, unique + path.extname(file.originalname));
    }
  });
  return multer({
    storage,
    limits: { fileSize: 10 * 1024 * 1024 },
    fileFilter(req, file, cb) {
      const ok = ['.pdf', '.doc', '.docx', '.jpg', '.jpeg', '.png'];
      if (ok.includes(path.extname(file.originalname).toLowerCase())) cb(null, true);
      else cb(new Error('Only PDF, DOC, DOCX, JPG, PNG files are allowed'));
    }
  });
}

// Show apply form
router.get('/apply/:jobId', (req, res) => {
  const db = getDb();
  const job = db.prepare("SELECT * FROM jobs WHERE id = ? AND status = 'active'").get(req.params.jobId);
  if (!job) return res.render('error', { message: 'This vacancy is no longer available.' });
  job.required_documents = job.required_documents ? JSON.parse(job.required_documents) : [];
  res.render('applications/apply', { job, error: null, success: false });
});

// Submit application
router.post('/apply/:jobId', (req, res) => {
  const db = getDb();
  const job = db.prepare("SELECT * FROM jobs WHERE id = ? AND status = 'active'").get(req.params.jobId);
  if (!job) return res.render('error', { message: 'This vacancy is no longer available.' });
  job.required_documents = job.required_documents ? JSON.parse(job.required_documents) : [];

  const uploadFields = [{ name: 'resume', maxCount: 1 }];
  job.required_documents.forEach((d, i) => uploadFields.push({ name: 'doc_' + i, maxCount: 1 }));

  getUpload(req.params.jobId).fields(uploadFields)(req, res, (err) => {
    if (err) return res.render('applications/apply', { job, error: err.message, success: false });

    const { full_name, email, phone, birth_date, address, education, experience, cover_letter } = req.body;
    if (!full_name || !email) {
      return res.render('applications/apply', { job, error: 'Full name and email are required.', success: false });
    }

    const documents = {};
    if (req.files) {
      job.required_documents.forEach((docName, i) => {
        const f = req.files['doc_' + i];
        if (f && f[0]) documents[docName] = '/uploads/job_' + req.params.jobId + '/' + f[0].filename;
      });
    }

    const resumePath = req.files && req.files.resume && req.files.resume[0]
      ? '/uploads/job_' + req.params.jobId + '/' + req.files.resume[0].filename
      : null;

    db.prepare(
      'INSERT INTO applications (job_id,full_name,email,phone,birth_date,address,education,experience,cover_letter,resume_path,documents) VALUES (?,?,?,?,?,?,?,?,?,?,?)'
    ).run(req.params.jobId, full_name, email, phone || null, birth_date || null,
      address || null, education || null, experience || null, cover_letter || null,
      resumePath, JSON.stringify(documents));

    res.render('applications/apply', { job, error: null, success: true });
  });
});

// HR: list applications for a job
router.get('/job/:jobId', requireHR, (req, res) => {
  const db = getDb();
  const job = db.prepare('SELECT * FROM jobs WHERE id = ?').get(req.params.jobId);
  if (!job) return res.render('error', { message: 'Job not found.' });

  const { status } = req.query;
  let sql = 'SELECT * FROM applications WHERE job_id = ?';
  const params = [req.params.jobId];
  if (status) { sql += ' AND status = ?'; params.push(status); }
  sql += ' ORDER BY created_at DESC';

  const applications = db.prepare(sql).all(...params);
  const stats = db.prepare('SELECT status, COUNT(*) as count FROM applications WHERE job_id = ? GROUP BY status').all(req.params.jobId);
  res.render('applications/list', { job, applications, stats, filterStatus: status || '' });
});

// HR: view single application
router.get('/:id', requireHR, (req, res) => {
  const db = getDb();
  const app = db.prepare(
    'SELECT a.*, j.title as job_title, j.department FROM applications a JOIN jobs j ON a.job_id = j.id WHERE a.id = ?'
  ).get(req.params.id);
  if (!app) return res.render('error', { message: 'Application not found.' });
  app.documents = app.documents ? JSON.parse(app.documents) : {};
  res.render('applications/detail', { app });
});

// HR: update status
router.post('/:id/status', requireHR, (req, res) => {
  const db = getDb();
  const { status, hr_notes } = req.body;
  const valid = ['new', 'reviewing', 'interview', 'offer', 'rejected'];
  if (!valid.includes(status)) return res.status(400).json({ error: 'Invalid status' });
  db.prepare("UPDATE applications SET status = ?, hr_notes = ?, updated_at = datetime('now') WHERE id = ?")
    .run(status, hr_notes || null, req.params.id);
  res.json({ success: true });
});

module.exports = router;
