// /entame-skill.md … 入口のスキル(_gateway.js)
import { headOf } from './_lib.js';
import { GATEWAY_MD } from './_gateway.js';
export async function onRequestGet() { return new Response(GATEWAY_MD, { headers: { 'content-type': 'text/markdown; charset=utf-8', 'cache-control': 'public, max-age=300' } }); }
export const onRequestHead = headOf(onRequestGet);
