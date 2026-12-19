import { headOf } from '../_lib.js';
// /category/<game|anime|music-video>(分野のスキル)
import { categoryPage } from '../_lists.js';
import { notFound } from '../s/[id].js';
export async function onRequestGet({ params, env }) {
  return (await categoryPage(env, params.id)) || notFound();
}

export const onRequestHead = headOf(onRequestGet);
