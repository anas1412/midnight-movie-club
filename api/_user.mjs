import { createHmac, timingSafeEqual } from 'node:crypto';

export const USER_COOKIE = '__Host-mmc-user';
export const STAYS = 30 * 24 * 60 * 60;
const PASS_STAYS = 7 * 24 * 60 * 60;

const sign = (secret, text) => createHmac('sha256', secret).update(`user:${text}`).digest('base64url');

export const signingSecret = () => process.env.SIGN_IN_SECRET?.trim() || null;

export function cookieOf(req, name) {
  for (const part of String(req.headers.cookie ?? '').split(';')) {
    const at = part.indexOf('=');
    if (part.slice(0, at).trim() === name) return part.slice(at + 1).trim();
  }
  return null;
}

const accountMark = (secret, id) => createHmac('sha256', secret).update(`account:${id}`).digest('base64url').slice(0, 22);

export function roomPass(id) {
  const secret = process.env.ROOM_PASS_SECRET?.trim();
  if (!secret) return null;
  const until = Date.now() + PASS_STAYS * 1000;
  const signed = (text) => createHmac('sha256', secret).update(text).digest('base64url'), pass = `${until}.${signed(`room:${until}`)}`;
  if (!id) return pass;
  const mark = accountMark(secret, id);
  return `${pass}.${mark}.${signed(`whose:${until}:${mark}`)}`;
}

export function visitPass({ id, name }) {
  const secret = process.env.VISIT_PASS_SECRET?.trim();
  if (!secret) return null;
  const text = Buffer.from(JSON.stringify({ id, name: [...name].slice(0, 60).join(''), until: Date.now() + PASS_STAYS * 1000 })).toString('base64url');
  return `${text}.${createHmac('sha256', secret).update(`visit:${text}`).digest('base64url')}`;
}

export function seal(user, secret) {
  const text = Buffer.from(JSON.stringify({ id: user.id, name: user.name, until: Date.now() + STAYS * 1000 })).toString('base64url');
  return `${text}.${sign(secret, text)}`;
}

export function whoIs(req) {
  const secret = signingSecret(), [text, mark] = (cookieOf(req, USER_COOKIE) ?? '').split('.');
  if (!secret || !text || !mark) return null;
  const right = Buffer.from(sign(secret, text)), given = Buffer.from(mark);
  if (right.length !== given.length || !timingSafeEqual(right, given)) return null;
  const { id, name, until } = JSON.parse(Buffer.from(text, 'base64url').toString());
  return Date.now() < until ? { id, name } : null;
}
