// Vercel function for /api/admin/stats. See admin.js.
import { adminApi } from '../../admin.js';

export default (req, res) => adminApi().stats(req, res);
