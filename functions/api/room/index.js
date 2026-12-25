// POST /api/room … 2 人で遊ぶゲームの部屋を作る(中身は functions/_room.js)
import { createRoom, preflight } from '../../_room.js';
export const onRequestPost = (ctx) => createRoom(ctx);
export const onRequestOptions = preflight;
