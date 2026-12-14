import dotenv from 'dotenv';

dotenv.config();

const nodeEnv = process.env.NODE_ENV || 'development';
const jwtSecret = String(process.env.JWT_SECRET || '').trim();

if (!jwtSecret || /^(GENERATE_A_RANDOM_SECRET|CHANGE_ME|development-secret)$/i.test(jwtSecret)) {
  throw new Error('Configura un JWT_SECRET aleatorio en backend/.env antes de iniciar el servidor.');
}

export const env = {
  nodeEnv,
  port: Number(process.env.PORT || 5000),
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:3000',
  auth: {
    jwt: {
      secret: jwtSecret,
      expiresIn: process.env.JWT_EXPIRES_IN || '2h',
    },
  },
  uploadDir: process.env.UPLOAD_DIR || 'uploads',
  smtp: {
    host: process.env.SMTP_HOST || '',
    port: Number(process.env.SMTP_PORT || 587),
    user: process.env.SMTP_USER || '',
    password: process.env.SMTP_PASSWORD || '',
    from: process.env.SMTP_FROM || '',
    secure: process.env.SMTP_SECURE === 'true',
    ehlo: process.env.SMTP_EHLO || 'cinegold.local',
    rejectUnauthorized: process.env.SMTP_REJECT_UNAUTHORIZED !== 'false',
  },
  payment: {
    provider: (process.env.PAYMENT_PROVIDER || 'pagadito').toLowerCase(),
    stripeSecretKey: process.env.STRIPE_SECRET_KEY || '',
    stripeWebhookSecret: process.env.STRIPE_WEBHOOK_SECRET || '',
    pagaditoUid: process.env.PAGADITO_UID || '',
    pagaditoWsk: process.env.PAGADITO_WSK || '',
    pagaditoSandbox: process.env.PAGADITO_SANDBOX !== 'false',
    pagaditoWebhookEnabled: process.env.PAGADITO_WEBHOOK_ENABLED === 'true',
    currency: process.env.PAYMENT_CURRENCY || 'nio',
  },
  db: {
    authMode: (process.env.DB_AUTH || 'windows').toLowerCase(),
    server: process.env.DB_SERVER || 'localhost\\CINEGOLD',
    port: process.env.DB_PORT ? Number(process.env.DB_PORT) : undefined,
    database: process.env.DB_DATABASE || 'CinegoldDB',
    user: process.env.DB_USER || '',
    password: process.env.DB_PASSWORD || '',
    odbcDriver: process.env.DB_ODBC_DRIVER || 'ODBC Driver 17 for SQL Server',
    options: {
      encrypt: process.env.DB_ENCRYPT === 'true',
      trustServerCertificate: process.env.DB_TRUST_SERVER_CERTIFICATE !== 'false',
      instanceName: process.env.DB_INSTANCE_NAME || '',
    },
    pool: {
      max: Math.max(10, Number(process.env.DB_POOL_MAX) || 100),
      min: 0,
      idleTimeoutMillis: 30000,
    },
  },
};
