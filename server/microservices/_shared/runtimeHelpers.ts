import type express from 'express';
import { GoogleGenAI } from '@google/genai';
import { platformEnv } from '../../config/env';

export function getRuntimeBaseUrl(req: express.Request): string {
  const proto = req.protocol || 'https';
  const host = req.get('host') || `127.0.0.1:${platformEnv.port}`;
  return (platformEnv.appUrl || `${proto}://${host}`).replace(/\/+$/, '');
}

const aiClient = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    })
  : null;

export const sharedGeminiClient: GoogleGenAI | null = aiClient;

export function getGeminiClient(): GoogleGenAI {
  if (!aiClient) {
    throw new Error('GEMINI_API_KEY is not configured in server environment');
  }
  return aiClient;
}

export const BUSINESS_KNOWLEDGE_SUMMARY = `
SUCCEZO BUSINESS OS — PLATFORM CAPABILITY & INDIA-FIRST OPERATIONS CONTEXT:
1. Platform Scope:
   - Unified operating system for solo founders through multi-branch enterprises across CRM 360, GST-compliant invoicing, double-entry accounting, POS/inventory, appointments, projects, HRMS, support, and LMS.
   - Multi-tenant architecture supporting cloud SaaS and self-hosted Docker/PostgreSQL deployments.
2. India-First Operations & Tax Defaults:
   - Default currency is Indian Rupee (INR / Rs.) with Lakh/Crore formatting, configurable multi-currency telemetry (USD, EUR, GBP, AED, CHF), and Asia/Kolkata default timezone.
   - GST place-of-supply calculations support CGST/SGST and IGST splits alongside HSN/SAC codes and effective-dated payroll rules.
3. Truthful Connectivity & Data Integrity:
   - Payment gateways (Razorpay, Cashfree, PayU, UPI QR), shipping carriers, WhatsApp Business API, Google Workspace, and Microsoft 365 never claim live completion unless verified by credentials and webhook signatures.
   - All optional industry packs (such as Retail, Education, Manufacturing, or Luxury Horology) activate cleanly on top of the shared core without bypassing tenant permissions.
`;
