/**
 * AUXILIA — Amplify Gen 2 auth configuration.
 *
 * Cognito for accounts only (spec §6). Anonymous users never authenticate.
 * Email OTP preferred; falls back to email + password if OTP flow doesn't cooperate.
 * Dashboard is a saved-plans folder, not a mood log.
 */

import { defineAuth } from '@aws-amplify/backend';

export const auth = defineAuth({
  loginWith: {
    email: { otpLogin: true },
  },
  userAttributes: {
    email: { required: true, mutable: false },
  },
});
