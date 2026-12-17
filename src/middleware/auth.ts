import type { NextFunction, Request, Response } from 'express';
import { verifyAccessToken } from '../config/supabase';

export async function requireAuth(req: Request, res: Response, next: NextFunction): Promise<void> {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Token autentikasi tidak ditemukan.' });
    return;
  }

  const token = header.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Token autentikasi kosong.' });
    return;
  }

  try {
    const verified = await verifyAccessToken(token);
    if (!verified) {
      res.status(401).json({ error: 'Sesi tidak valid atau sudah kedaluwarsa.' });
      return;
    }

    req.user = verified.user;
    req.supabase = verified.client;
    next();
  } catch (err) {
    next(err);
  }
}
