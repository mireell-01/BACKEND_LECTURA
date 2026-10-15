import { Injectable } from '@nestjs/common';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import * as argon2 from 'argon2';
import { generateSecret, generateURI, verifySync } from 'otplib';
import { uuidv7 } from 'uuidv7';
import { IdentitySecurity } from '../../application/ports/iam.ports';
import { Actor } from '../../domain/entities/identity';
import { Environment } from '../../../../config/environment';

@Injectable()
export class NodeIdentitySecurity extends IdentitySecurity {
  private readonly key: Buffer;
  private readonly compromised = new Set(
    readFileSync(resolve('assets/security/common-passwords.txt'), 'utf8')
      .split(/\r?\n/)
      .filter(Boolean)
      .map((value) => value.toLowerCase()),
  );
  constructor(
    private readonly jwt: JwtService,
    config: ConfigService<Environment, true>,
  ) {
    super();
    const encryptionKey: string = config.get('MFA_ENCRYPTION_KEY', { infer: true });
    this.key = Buffer.from(encryptionKey, 'hex');
  }
  id(): string {
    return uuidv7();
  }
  now(): Date {
    return new Date();
  }
  hash(value: string): Promise<string> {
    return argon2.hash(value, {
      type: argon2.argon2id,
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 1,
    });
  }
  compromisedPassword(value: string): boolean {
    return this.compromised.has(value.trim().toLowerCase());
  }
  async verify(hash: string, value: string): Promise<boolean> {
    try {
      return await argon2.verify(hash, value);
    } catch {
      return false;
    }
  }
  opaque(): string {
    return randomBytes(32).toString('hex');
  }
  digest(value: string): string {
    return createHash('sha256').update(value).digest('hex');
  }
  sign(actor: Actor): Promise<string> {
    return this.jwt.signAsync(
      { sub: actor.id, sid: actor.sessionId, tipo: actor.tipo },
      {
        algorithm: 'HS256',
        expiresIn: '15m',
        issuer: 'lectoaventura',
        audience: 'lectoaventura-app',
      },
    );
  }
  async decode(token: string): Promise<{ sub: string; sid: string; tipo: Actor['tipo'] }> {
    const claims = await this.jwt.verifyAsync<{ sub: string; sid: string; tipo: Actor['tipo'] }>(
      token,
      { algorithms: ['HS256'], issuer: 'lectoaventura', audience: 'lectoaventura-app' },
    );
    if (!claims.sub || !claims.sid || !['ADULTO', 'ESTUDIANTE'].includes(claims.tipo))
      throw new Error('Claims inválidos');
    return claims;
  }
  newMfaSecret(): string {
    return generateSecret();
  }
  encrypt(secret: string): Uint8Array {
    const nonce = randomBytes(12);
    const cipher = createCipheriv('aes-256-gcm', this.key, nonce);
    const encrypted = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()]);
    return Buffer.concat([nonce, cipher.getAuthTag(), encrypted]);
  }
  decrypt(secret: Uint8Array): string {
    const bytes = Buffer.from(secret);
    const decipher = createDecipheriv('aes-256-gcm', this.key, bytes.subarray(0, 12));
    decipher.setAuthTag(bytes.subarray(12, 28));
    return Buffer.concat([decipher.update(bytes.subarray(28)), decipher.final()]).toString('utf8');
  }
  verifyTotp(secret: string, code: string): boolean {
    if (!/^\d{6}$/.test(code)) return false;
    return verifySync({ secret, token: code }).valid;
  }
  mfaUri(secret: string, email: string): string {
    return generateURI({ label: email, issuer: 'LectoAventura', secret });
  }
}
