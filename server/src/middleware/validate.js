import { z } from 'zod';

const email = z.string().trim().toLowerCase().email('Enter a valid email address').max(254);

export const schemas = {
  signup: z.object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(60),
    email,
    // bcrypt only uses the first 72 bytes
    password: z.string().min(8, 'Password must be at least 8 characters').max(72),
  }),
  verifyOtp: z.object({
    email,
    otp: z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code'),
  }),
  resendOtp: z.object({ email }),
  login: z.object({ email, password: z.string().min(1, 'Enter your password').max(72) }),
  updateMe: z
    .object({
      name: z.string().trim().min(2).max(60).optional(),
      bio: z.string().trim().max(280).optional(),
    })
    .refine((v) => v.name !== undefined || v.bio !== undefined, { message: 'Nothing to update' }),
  friendRequest: z
    .object({
      userId: z.string().regex(/^[a-f\d]{24}$/i, 'Invalid user id').optional(),
      email: email.optional(),
    })
    .refine((v) => v.userId || v.email, { message: 'Provide an email address' }),
  sendMessage: z.object({ text: z.string().trim().min(1, 'Write a message').max(2000) }),
  report: z.object({
    reportedSocketUserId: z.string().regex(/^[a-f\d]{24}$/i, 'Invalid user id'),
    reason: z.string().trim().min(3, 'Tell us briefly what happened').max(500),
  }),
};

/** Validates and replaces req.body with the parsed (trimmed / lowercased) value. */
export const validate = (schema) => (req, res, next) => {
  const result = schema.safeParse(req.body ?? {});
  if (!result.success) return next(result.error);
  req.body = result.data;
  next();
};
