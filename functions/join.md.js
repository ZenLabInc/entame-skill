import { headOf } from './_lib.js';
import { JOIN_MD } from './_join.js';
export async function onRequestGet() { return new Response(JOIN_MD, { headers: { 'content-type': 'text/markdown; charset=utf-8', 'cache-control': 'public, max-age=300' } }); }
export const onRequestHead = headOf(onRequestGet);
