function requireHR(req, res, next) {
  if (!req.session.user || !['hr', 'admin'].includes(req.session.user.role)) {
    return res.status(403).render('error', { message: 'Access denied. HR credentials required.' });
  }
  next();
}

function requireAdmin(req, res, next) {
  if (!req.session.user || req.session.user.role !== 'admin') {
    return res.status(403).render('error', { message: 'Access denied. Admin credentials required.' });
  }
  next();
}

module.exports = { requireHR, requireAdmin };
