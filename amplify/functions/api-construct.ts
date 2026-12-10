import { defineFunction } from '@aws-amplify/backend';

export const apiFunction = defineFunction({
  name: 'auxilia-api',
  entry: './api.ts',
  timeoutSeconds: 10,
  memoryMB: 512,
});
