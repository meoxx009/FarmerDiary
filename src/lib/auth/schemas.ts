import { z } from "zod";

export const POLICY_VERSION = "2026-draft-1";

export type AuthValidationCode =
  | "nameRequired"
  | "nameTooLong"
  | "emailInvalid"
  | "passwordRequired"
  | "passwordMin8"
  | "passwordTooLong"
  | "confirmMismatch"
  | "consentRequired"
  | "deleteConfirmRequired";

export type PasswordStrengthLevel = "weak" | "fair" | "good" | "strong";

export interface PasswordStrengthResult {
  score: 0 | 1 | 2 | 3 | 4;
  level: PasswordStrengthLevel;
}

export function evaluatePasswordStrength(
  password: string
): PasswordStrengthResult {
  if (!password) return { score: 0, level: "weak" };
  let points = 0;
  if (password.length >= 8) points += 1;
  if (password.length >= 12) points += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) points += 1;
  if (/\d/.test(password) && /[^A-Za-z0-9]/.test(password)) points += 1;
  else if (/\d/.test(password) || /[^A-Za-z0-9]/.test(password)) points += 0.5;

  const rounded = Math.min(4, Math.max(1, Math.round(points))) as 1 | 2 | 3 | 4;
  const level: PasswordStrengthLevel =
    rounded <= 1
      ? "weak"
      : rounded === 2
        ? "fair"
        : rounded === 3
          ? "good"
          : "strong";
  return { score: rounded, level };
}

export const signupSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "nameRequired")
    .max(80, "nameTooLong"),
  email: z.string().trim().email("emailInvalid"),
  password: z
    .string()
    .min(8, "passwordMin8")
    .max(128, "passwordTooLong"),
  consent: z.boolean().refine((val) => val === true, {
    message: "consentRequired",
  }),
});

export type SignupInput = z.infer<typeof signupSchema>;

export const loginSchema = z.object({
  email: z.string().trim().email("emailInvalid"),
  password: z.string().min(1, "passwordRequired").max(128, "passwordTooLong"),
});

export type LoginInput = z.infer<typeof loginSchema>;

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email("emailInvalid"),
});

export type ForgotPasswordInput = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z
  .object({
    password: z
      .string()
      .min(8, "passwordMin8")
      .max(128, "passwordTooLong"),
    confirmPassword: z.string().min(1, "passwordRequired"),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "confirmMismatch",
    path: ["confirmPassword"],
  });

export type ResetPasswordInput = z.infer<typeof resetPasswordSchema>;

export const deleteAccountSchema = z.object({
  confirmation: z.literal("DELETE", {
    message: "deleteConfirmRequired",
  }),
});

export type DeleteAccountInput = z.infer<typeof deleteAccountSchema>;
