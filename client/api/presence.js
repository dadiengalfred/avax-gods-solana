// Vercel function for /api/presence. One warm instance keeps the lobby map;
// hosts check in every 4 seconds, so a cold start repopulates within seconds.
import { presence } from '../presence.js';

export default presence();
