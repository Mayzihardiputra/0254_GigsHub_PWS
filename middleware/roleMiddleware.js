/**
 * Role-Based Access Control (FR-08).
 * Contoh: router.post('/events', authenticate, authorize('ORGANIZER'), ...)
 * Akses lintas peran ditolak dengan HTTP 403.
 */
function authorize(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ message: 'Silakan login terlebih dahulu.' });
    }

    if (!allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        message: `Akses ditolak. Endpoint ini hanya untuk role: ${allowedRoles.join(', ')}.`
      });
    }

    return next();
  };
}

module.exports = authorize;
