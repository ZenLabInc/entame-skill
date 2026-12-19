import { headOf } from '../_lib.js';
// /genre/(ジャンルの一覧)と /genre/<id>(そのジャンルのスキル)
import { genrePage, genreIndex } from '../_lists.js';
import { notFound } from '../s/[id].js';
export async function onRequestGet({ params, env }) {
  const id = (params.id || [])[0];
  if (!id) return genreIndex(env);
  return (await genrePage(env, id)) || notFound();
}

export const onRequestHead = headOf(onRequestGet);
