/**
 * End-to-End Tests for Auth
 *
 * Tests for user registration and login functionality including:
 * - User registration with valid/invalid data
 * - User login with correct/incorrect credentials
 * - JWT token validation
 * - Protected route access
 */

import request from 'supertest';
import jwt from 'jsonwebtoken';
import { createTestApp, createTestUser } from './helpers/testApp';
import { getTestDb } from './setup';
import { clearTokenDenylistForTesting, tokenDenylistSizeForTesting } from '../routes/auth';

let app: any;

beforeAll(async () => {
  app = await createTestApp();
});

describe('Authentication', () => {
  describe('POST /api/register', () => {
    it('should register a new user successfully', async () => {
      const response = await request(app).post('/api/register').send({
        email: 'newuser@example.com',
        password: 'securepassword123',
        name: 'New User',
      });

      expect(response.status).toBe(201);
      expect(response.body).toHaveProperty('accessToken');
      expect(response.body.user).toEqual({
        id: expect.any(Number),
        email: 'newuser@example.com',
        name: 'New User',
      });
    });

    it('should register a user without a name', async () => {
      const response = await request(app).post('/api/register').send({
        email: 'noname@example.com',
        password: 'securepassword123',
      });

      expect(response.status).toBe(201);
      expect(response.body.user.name).toBeNull();
    });

    it('should reject duplicate email registration', async () => {
      // First registration
      await request(app).post('/api/register').send({
        email: 'duplicate@example.com',
        password: 'password123',
        name: 'First User',
      });

      // Second registration with same email
      const response = await request(app).post('/api/register').send({
        email: 'duplicate@example.com',
        password: 'different123',
        name: 'Second User',
      });

      expect(response.status).toBe(409);
      expect(response.body.message).toBe('Email already registered');
    });

    it('should hash the password before storing', async () => {
      await request(app).post('/api/register').send({
        email: 'hashtest@example.com',
        password: 'plaintextpassword',
        name: 'Hash Test',
      });

      const db = getTestDb();
      const stmt = db.prepare('SELECT password FROM account WHERE email = ?');
      const result = stmt.get('hashtest@example.com') as { password: string };

      // Password should be hashed (bcrypt hashes start with $2b$)
      expect(result.password).toMatch(/^\$2[aby]\$/);
      expect(result.password).not.toBe('plaintextpassword');
    });

    it('should return a valid JWT token', async () => {
      const response = await request(app).post('/api/register').send({
        email: 'jwttest@example.com',
        password: 'password123',
        name: 'JWT Test',
      });

      const token = response.body.accessToken;

      // Token should have 3 parts separated by dots
      expect(token.split('.').length).toBe(3);

      // Should be able to use the token to access protected routes
      const protectedResponse = await request(app)
        .get('/api/pins')
        .set('Authorization', `Bearer ${token}`);

      expect(protectedResponse.status).toBe(200);
    });
  });

  describe('POST /api/login', () => {
    beforeEach(async () => {
      await createTestUser('login@example.com', 'correctpassword', 'Login User');
    });

    it('should login with correct credentials', async () => {
      const response = await request(app).post('/api/login').send({
        email: 'login@example.com',
        password: 'correctpassword',
      });

      expect(response.status).toBe(200);
      expect(response.body).toHaveProperty('accessToken');
      expect(response.body.user).toEqual({
        id: expect.any(Number),
        email: 'login@example.com',
        name: 'Login User',
      });
    });

    it('should reject login with incorrect password', async () => {
      const response = await request(app).post('/api/login').send({
        email: 'login@example.com',
        password: 'wrongpassword',
      });

      expect(response.status).toBe(401);
      expect(response.body.message).toBe('Invalid credentials');
    });

    it('should reject login with non-existent email', async () => {
      const response = await request(app).post('/api/login').send({
        email: 'nonexistent@example.com',
        password: 'anypassword',
      });

      expect(response.status).toBe(401);
      expect(response.body.message).toBe('Invalid credentials');
    });

    it('should return a usable JWT token', async () => {
      const response = await request(app).post('/api/login').send({
        email: 'login@example.com',
        password: 'correctpassword',
      });

      const token = response.body.accessToken;

      // Use token to access protected route
      const protectedResponse = await request(app)
        .get('/api/pins')
        .set('Authorization', `Bearer ${token}`);

      expect(protectedResponse.status).toBe(200);
    });
  });

  describe('Authentication Middleware', () => {
    it('should reject requests without authorization header', async () => {
      const response = await request(app).get('/api/pins');

      expect(response.status).toBe(401);
      expect(response.body.message).toBe('No token provided');
    });

    it('should reject requests with invalid token', async () => {
      const response = await request(app)
        .get('/api/pins')
        .set('Authorization', 'Bearer invalidtoken');

      expect(response.status).toBe(401);
      expect(response.body.message).toBe('Invalid token');
    });

    it('should reject requests with malformed authorization header', async () => {
      const response = await request(app)
        .get('/api/pins')
        .set('Authorization', 'NotBearer token');

      expect(response.status).toBe(401);
    });

    it('should accept requests with valid token', async () => {
      const { token } = await createTestUser();

      const response = await request(app)
        .get('/api/pins')
        .set('Authorization', `Bearer ${token}`);

      expect(response.status).toBe(200);
    });

    it('should reject expired tokens', async () => {
      // Sign with a past exp claim to guarantee the token is already expired.
      const expiredToken = jwt.sign(
        { id: 999, exp: Math.floor(Date.now() / 1000) - 3600 },
        process.env.SECRET as string,
        { algorithm: 'HS256' }
      );

      const response = await request(app)
        .get('/api/pins')
        .set('Authorization', `Bearer ${expiredToken}`);

      expect(response.status).toBe(401);
      expect(response.body.message).toBe('Invalid token');
    });
  });

  describe('POST /api/logout', () => {
    it('should clear the cookie and revoke the token', async () => {
      const { token } = await createTestUser();

      const response = await request(app)
        .post('/api/logout')
        .set('Authorization', `Bearer ${token}`);

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ message: 'Logged out' });
      expect(String(response.headers['set-cookie'])).toMatch(/accessToken=;/);

      // The same token must no longer work.
      const after = await request(app).get('/api/pins').set('Authorization', `Bearer ${token}`);
      expect(after.status).toBe(401);
    });

    it('should succeed when called without a session', async () => {
      const response = await request(app).post('/api/logout');
      expect(response.status).toBe(200);
    });

    describe('denylist hygiene (logout is unauthenticated, so it must not trust the token it is given)', () => {
      beforeEach(() => clearTokenDenylistForTesting());

      const logoutWith = (token: string) =>
        request(app).post('/api/logout').set('Authorization', `Bearer ${token}`);

      it('should not store a token signed with the wrong secret', async () => {
        const forged = jwt.sign({ id: 1, exp: 9999999999 }, 'not-the-real-secret', { algorithm: 'HS256' });

        const response = await logoutWith(forged);

        expect(response.status).toBe(200);
        expect(tokenDenylistSizeForTesting()).toBe(0);
      });

      it('should not store garbage or an unsigned token', async () => {
        const unsigned = jwt.sign({ id: 1, exp: 9999999999 }, '', { algorithm: 'none' } as any);
        await logoutWith('x'.repeat(5000));
        await logoutWith(unsigned);

        expect(tokenDenylistSizeForTesting()).toBe(0);
      });

      it('should not store an already-expired token', async () => {
        const expired = jwt.sign({ id: 1, exp: Math.floor(Date.now() / 1000) - 60 }, process.env.SECRET as string, { algorithm: 'HS256' });

        await logoutWith(expired);

        expect(tokenDenylistSizeForTesting()).toBe(0);
      });

      it('should still store a genuine token until it expires', async () => {
        const { token } = await createTestUser();

        await logoutWith(token);

        expect(tokenDenylistSizeForTesting()).toBe(1);
      });
    });
  });

  describe('Heartbeat (No Auth Required)', () => {
    it('should return ok status without authentication', async () => {
      const response = await request(app).get('/heartbeat');

      expect(response.status).toBe(200);
      expect(response.body).toEqual({
        status: 'ok',
        timestamp: expect.any(Number),
      });
    });
  });
});
