// Vercel function for /api/admin/login. See admin.js.
import { adminApi } from '../../admin.js';

export default (req, res) => adminApi().login(req, res);
