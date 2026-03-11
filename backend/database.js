/**
 * database.js
 * Uses sql.js — pure JavaScript SQLite, NO C++ compilation, works on Windows without Visual Studio.
 */
const initSqlJs = require('sql.js');
const bcrypt = require('bcryptjs');
const path = require('path');
const fs = require('fs');

const DB_PATH = process.env.DB_PATH || path.join(__dirname, 'hr_portal.db');

let _rawDb = null;
let _saveTimer = null;
let _wrapper = null;

function scheduleSave() {
  clearTimeout(_saveTimer);
  _saveTimer = setTimeout(() => {
    if (_rawDb) {
      try {
        const data = _rawDb.export();
        const dir = path.dirname(DB_PATH);
        if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
        fs.writeFileSync(DB_PATH, Buffer.from(data));
      } catch (e) {
        console.error('DB save error:', e.message);
      }
    }
  }, 300);
}

class DB {
  prepare(sql) {
    const raw = _rawDb;
    return {
      run(...args) {
        const stmt = raw.prepare(sql);
        stmt.run(args.map(v => (v === undefined ? null : v)));
        stmt.free();
        scheduleSave();
      },
      get(...args) {
        const stmt = raw.prepare(sql);
        stmt.bind(args.map(v => (v === undefined ? null : v)));
        let row = null;
        if (stmt.step()) {
          const cols = stmt.getColumnNames();
          const vals = stmt.get();
          row = {};
          cols.forEach((c, i) => { row[c] = vals[i]; });
        }
        stmt.free();
        return row;
      },
      all(...args) {
        const stmt = raw.prepare(sql);
        stmt.bind(args.map(v => (v === undefined ? null : v)));
        const rows = [];
        while (stmt.step()) {
          const cols = stmt.getColumnNames();
          const vals = stmt.get();
          const row = {};
          cols.forEach((c, i) => { row[c] = vals[i]; });
          rows.push(row);
        }
        stmt.free();
        return rows;
      }
    };
  }

  exec(sql) {
    _rawDb.run(sql);
    scheduleSave();
    return this;
  }
}

async function initDatabase() {
  const SQL = await initSqlJs();

  if (fs.existsSync(DB_PATH)) {
    const buf = fs.readFileSync(DB_PATH);
    _rawDb = new SQL.Database(buf);
  } else {
    _rawDb = new SQL.Database();
  }

  _wrapper = new DB();

  // Create tables
  _rawDb.run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      email TEXT UNIQUE NOT NULL,
      password TEXT NOT NULL,
      role TEXT DEFAULT 'candidate',
      full_name TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);
  _rawDb.run(`
    CREATE TABLE IF NOT EXISTS jobs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      department TEXT NOT NULL,
      type TEXT DEFAULT 'full-time',
      location TEXT DEFAULT 'Astana, Kazakhstan',
      description TEXT NOT NULL,
      requirements TEXT NOT NULL,
      salary_from INTEGER,
      salary_to INTEGER,
      currency TEXT DEFAULT 'KZT',
      required_documents TEXT,
      deadline DATE,
      status TEXT DEFAULT 'active',
      created_by INTEGER,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);
  _rawDb.run(`
    CREATE TABLE IF NOT EXISTS applications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      job_id INTEGER,
      full_name TEXT NOT NULL,
      email TEXT NOT NULL,
      phone TEXT,
      birth_date TEXT,
      address TEXT,
      education TEXT,
      experience TEXT,
      cover_letter TEXT,
      resume_path TEXT,
      documents TEXT,
      status TEXT DEFAULT 'new',
      hr_notes TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);
  _rawDb.run(`
    CREATE TABLE IF NOT EXISTS job_views (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      job_id INTEGER,
      viewed_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // Seed HR admin
  const adminExists = _wrapper.prepare('SELECT id FROM users WHERE email = ?').get('hr@astanait.edu.kz');
  if (!adminExists) {
    const h = bcrypt.hashSync('Admin@2024', 10);
    _wrapper.prepare('INSERT INTO users (email,password,role,full_name) VALUES (?,?,?,?)')
      .run('hr@astanait.edu.kz', h, 'hr', 'HR Department AITU');
    console.log('  Created HR account: hr@astanait.edu.kz / Admin@2024');
  }

  const superExists = _wrapper.prepare('SELECT id FROM users WHERE email = ?').get('admin@astanait.edu.kz');
  if (!superExists) {
    const h = bcrypt.hashSync('SuperAdmin@2024', 10);
    _wrapper.prepare('INSERT INTO users (email,password,role,full_name) VALUES (?,?,?,?)')
      .run('admin@astanait.edu.kz', h, 'admin', 'System Administrator');
  }

  // Seed sample jobs
  const jobCount = _wrapper.prepare('SELECT COUNT(*) as c FROM jobs').get();
  if (!jobCount || jobCount.c === 0) {
    const hr = _wrapper.prepare('SELECT id FROM users WHERE email = ?').get('hr@astanait.edu.kz');
    const ins = _wrapper.prepare(
      'INSERT INTO jobs (title,department,type,description,requirements,salary_from,salary_to,currency,required_documents,deadline,status,created_by) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)'
    );

    ins.run(
      'Senior Software Engineer', 'School of Information Technology', 'full-time',
      'We are looking for an experienced Senior Software Engineer to join our faculty.\n\nResponsibilities:\n- Teach undergraduate and graduate courses in software engineering\n- Conduct research in your area of expertise\n- Mentor students on projects\n- Participate in curriculum development',
      '- Masters or PhD in Computer Science\n- 5+ years of industry experience\n- Strong skills in Python, Java or C++\n- English and Kazakh/Russian fluency',
      350000, 600000, 'KZT',
      JSON.stringify(['CV/Resume', 'Cover Letter', 'Diploma copies', 'Publications list', 'Teaching certificate']),
      '2025-06-30', 'active', hr.id
    );

    ins.run(
      'Data Science Instructor', 'School of Digital Technologies', 'full-time',
      'Seeking a talented Data Science Instructor to develop and deliver ML and AI courses.\n\nResponsibilities:\n- Design and teach data science courses\n- Develop hands-on laboratory work\n- Guide student capstone projects\n- Collaborate with industry partners',
      '- PhD or Masters in Data Science or Computer Science\n- Experience with TensorFlow, PyTorch, Scikit-learn\n- Cloud platforms experience (AWS, GCP, Azure)\n- Clear communication skills in English',
      400000, 700000, 'KZT',
      JSON.stringify(['CV/Resume', 'Cover Letter', 'Project Portfolio', 'Diploma copies', 'Two References']),
      '2025-05-15', 'active', hr.id
    );

    ins.run(
      'HR Manager', 'Human Resources Department', 'full-time',
      'Looking for an experienced HR Manager to join our administrative team.\n\nResponsibilities:\n- Manage recruitment for academic and administrative staff\n- Develop HR policies and procedures\n- Handle employee relations\n- Coordinate professional development programs',
      '- Bachelors in HR Management or related field\n- 3+ years of HR experience\n- Knowledge of Kazakhstan labor law\n- Fluency in Kazakh, Russian and English',
      250000, 400000, 'KZT',
      JSON.stringify(['CV/Resume', 'Cover Letter', 'Diploma copy', 'Work book copy', 'References']),
      '2025-04-30', 'active', hr.id
    );

    console.log('  Sample jobs seeded');
  }

  scheduleSave();
  console.log('  Database ready: ' + DB_PATH);
  return _wrapper;
}

function getDb() {
  return _wrapper;
}

module.exports = { initDatabase, getDb };
