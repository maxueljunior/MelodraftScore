// The Vitrine's own drawings (vitrine/src/art.ts), only the ones this site shows.
import type { APIRoute, GetStaticPaths } from 'astro';
import { draw } from '../../../../vitrine/src/art';
import { SHOWN } from '../../vitrineArt';

export const getStaticPaths: GetStaticPaths = () => SHOWN.map((file) => ({ params: { file } }));
export const GET: APIRoute = ({ params }) => new Response(draw(`${params.file}.svg`), { headers: { 'Content-Type': 'image/svg+xml' } });
