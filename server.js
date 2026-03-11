const express = require('express');
const session = require('express-session');
const path = require('path');
const fs = require('fs');
const { initDatabase } = require('./backend/database');

const app = express();
const PORT = process.env.PORT || 3000;

// Uploads dir
const uploadsDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

// View engine
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'frontend', 'views'));

// Middleware
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(express.static(path.join(__dirname, 'frontend', 'public')));
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// Session (memory store - no native deps)
app.use(session({
  secret: process.env.SESSION_SECRET || 'astanait-hr-secret-2024',
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 7 * 24 * 60 * 60 * 1000 }
}));

// Make user available in all views
app.use((req, res, next) => {
  res.locals.user = req.session.user || null;
  next();
});

// Init DB, then start
initDatabase().then(() => {
  const authRoutes = require('./backend/routes/auth');
  const jobRoutes = require('./backend/routes/jobs');
  const applicationRoutes = require('./backend/routes/applications');
  const adminRoutes = require('./backend/routes/admin');

  app.use('/', authRoutes);
  app.use('/jobs', jobRoutes);
  app.use('/applications', applicationRoutes);
  app.use('/admin', adminRoutes);
  app.get('/', (req, res) => res.redirect('/jobs'));

  // 404
  app.use((req, res) => {
    res.status(404).render('error', { message: 'Page not found.' });
  });

  app.listen(PORT, () => {
    console.log('');
    console.log('  AITU HR Portal is running!');
    console.log('  Open: http://localhost:' + PORT);
    console.log('  HR Login: hr@astanait.edu.kz / Admin@2024');
    console.log('');
  });
}).catch(err => {
  console.error('Database init failed:', err);
  process.exit(1);
});
