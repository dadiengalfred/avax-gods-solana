// Vercel function for /api/lobby: matchmaking, rooms and invites.
import { lobbyApi } from '../lobbyServer.js';

export default (req, res) => lobbyApi().handle(req, res);
