// Vercel function for /api/admin/logout. See admin.js.
import { adminApi } from '../../admin.js';

export default (req, res) => adminApi().logout(req, res);
