// POST /api/room/<code> … 招待された人が読む・返事を置く、作った人が待つ(中身は functions/_room.js)
import { useRoom, preflight } from '../../_room.js';
export const onRequestPost = (ctx) => useRoom(ctx);
export const onRequestOptions = preflight;
